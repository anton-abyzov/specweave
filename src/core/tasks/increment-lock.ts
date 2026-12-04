/**
 * Cross-process per-increment lockfile (`.lifecycle.lock`) that serializes
 * status transitions (`plan`, `start`, `pause`, `resume`, `abandon`, `complete`)
 * against task work mutations (`task claim`, `task done`, `task release`,
 * `task block`, `task skip`).
 *
 * Uses atomic `O_CREAT | O_EXCL` (`wx`) file creation with PID-liveness-checked
 * and reclaim-serialized stale recovery so a live holder's lock is never stolen.
 *
 * @module core/tasks/increment-lock
 */

import * as fs from 'fs';
import * as path from 'path';

const LOCK_FILENAME = '.lifecycle.lock';
const RECLAIM_LOCK_SUFFIX = '.reclaim';
const DEFAULT_TIMEOUT_MS = 5_000;
const CORRUPT_LOCK_GRACE_MS = 2_000;
const RETRY_SLEEP_MS = 20;

const sleepArray = new Int32Array(new SharedArrayBuffer(4));

function sleepSync(ms: number): void {
  Atomics.wait(sleepArray, 0, 0, ms);
}

function sleepAsync(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    // EPERM means the process exists under another user; ESRCH means dead.
    return code === 'EPERM';
  }
}

interface ParsedLock {
  pid?: number;
  token?: string;
}

function parseLockFile(lockPath: string): { stat: fs.Stats; parsed: ParsedLock | null } | null {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(lockPath);
  } catch {
    return null;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(lockPath, 'utf-8')) as {
      pid?: unknown;
      token?: unknown;
    };
    const pid = typeof raw?.pid === 'number' && Number.isInteger(raw.pid) && raw.pid > 0 ? raw.pid : undefined;
    const token = typeof raw?.token === 'string' && raw.token.length > 0 ? raw.token : undefined;
    return { stat, parsed: { pid, token } };
  } catch {
    return { stat, parsed: null };
  }
}

/**
 * Determine whether a lockfile is stale.
 * A lock held by a live PID is NEVER considered stale regardless of age.
 * Only locks whose owner PID is dead, or unparseable/corrupt lockfiles past the
 * grace window, may be reclaimed.
 */
function isLockStale(lockPath: string, corruptGraceMs: number): boolean {
  const info = parseLockFile(lockPath);
  if (!info) return false;
  if (info.parsed?.pid !== undefined) {
    return !isPidAlive(info.parsed.pid);
  }
  return Date.now() - info.stat.mtimeMs > corruptGraceMs;
}

/**
 * Ownership-safe stale reclamation serialized through a short-lived `.reclaim`
 * sentinel so two waiters never race to unlink a freshly re-acquired live lock.
 */
function tryReclaimStaleLock(lockPath: string, corruptGraceMs: number): boolean {
  if (!isLockStale(lockPath, corruptGraceMs)) return false;

  const reclaimPath = `${lockPath}${RECLAIM_LOCK_SUFFIX}`;
  const reclaimToken = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  let acquiredReclaim = false;
  try {
    const fd = fs.openSync(reclaimPath, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, token: reclaimToken }), 'utf-8');
    } finally {
      fs.closeSync(fd);
    }
    acquiredReclaim = true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EEXIST' && isLockStale(reclaimPath, CORRUPT_LOCK_GRACE_MS)) {
      try {
        fs.unlinkSync(reclaimPath);
      } catch {
        // Another process reclaimed it.
      }
    }
    return false;
  }

  try {
    // Re-verify inside the serialized reclaim section before unlinking.
    const info = parseLockFile(lockPath);
    if (!info) return false;
    const stillStale =
      info.parsed?.pid !== undefined
        ? !isPidAlive(info.parsed.pid)
        : Date.now() - info.stat.mtimeMs > corruptGraceMs;
    if (!stillStale) return false;
    try {
      fs.unlinkSync(lockPath);
      return true;
    } catch {
      return false;
    }
  } finally {
    if (acquiredReclaim) {
      try {
        const current = parseLockFile(reclaimPath);
        if (current?.parsed?.token === reclaimToken) {
          fs.unlinkSync(reclaimPath);
        }
      } catch {
        // Ignore cleanup race.
      }
    }
  }
}

function tryCreateLockFile(lockPath: string, token: string): boolean {
  const payload =
    JSON.stringify({ pid: process.pid, token, acquiredAt: new Date().toISOString() }) + '\n';
  try {
    const fd = fs.openSync(lockPath, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, payload, 'utf-8');
    } finally {
      fs.closeSync(fd);
    }
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'EEXIST') throw err;
    return false;
  }
}

function releaseLockFile(lockPath: string, token: string): void {
  try {
    const current = parseLockFile(lockPath);
    if (current?.parsed?.token === token) {
      fs.unlinkSync(lockPath);
    }
  } catch {
    // Already removed or unreadable; ignore.
  }
}

export interface IncrementLockOptions {
  timeoutMs?: number;
  /** Grace window before reclaiming an unparseable/corrupt lockfile without a valid PID. */
  staleMs?: number;
}

/**
 * Run synchronous `fn` while holding `<incrementDir>/.lifecycle.lock`.
 * Re-entrant within the same synchronous call stack for the same directory.
 */
const heldInProcess = new Set<string>();
const asyncQueues = new Map<string, Promise<void>>();

export function withIncrementLock<T>(
  incrementDir: string,
  fn: () => T,
  opts: IncrementLockOptions = {}
): T {
  const resolvedDir = path.resolve(incrementDir);
  if (heldInProcess.has(resolvedDir)) {
    return fn();
  }

  const lockPath = path.join(resolvedDir, LOCK_FILENAME);
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const corruptGraceMs = Math.min(opts.staleMs ?? CORRUPT_LOCK_GRACE_MS, CORRUPT_LOCK_GRACE_MS);
  const deadline = Date.now() + timeoutMs;
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  while (!tryCreateLockFile(lockPath, token)) {
    if (tryReclaimStaleLock(lockPath, corruptGraceMs)) {
      continue;
    }
    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for increment lifecycle lock: ${lockPath}`);
    }
    sleepSync(RETRY_SLEEP_MS);
  }

  heldInProcess.add(resolvedDir);
  try {
    return fn();
  } finally {
    heldInProcess.delete(resolvedDir);
    releaseLockFile(lockPath, token);
  }
}

/**
 * Run async `fn` while holding `<incrementDir>/.lifecycle.lock` across both
 * concurrent in-process callers and separate OS processes.
 */
export async function withIncrementLockAsync<T>(
  incrementDir: string,
  fn: () => Promise<T>,
  opts: IncrementLockOptions = {}
): Promise<T> {
  const resolvedDir = path.resolve(incrementDir);
  const lockPath = path.join(resolvedDir, LOCK_FILENAME);
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const corruptGraceMs = Math.min(opts.staleMs ?? CORRUPT_LOCK_GRACE_MS, CORRUPT_LOCK_GRACE_MS);
  const deadline = Date.now() + timeoutMs;

  const prior = asyncQueues.get(resolvedDir) ?? Promise.resolve();
  let releaseQueue!: () => void;
  const next = new Promise<void>((resolve) => {
    releaseQueue = resolve;
  });
  const chained = prior.then(() => next);
  asyncQueues.set(resolvedDir, chained);

  await prior;
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  let acquiredDisk = false;
  try {
    while (!tryCreateLockFile(lockPath, token)) {
      if (tryReclaimStaleLock(lockPath, corruptGraceMs)) {
        continue;
      }
      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for increment lifecycle lock: ${lockPath}`);
      }
      await sleepAsync(RETRY_SLEEP_MS);
    }
    acquiredDisk = true;
    heldInProcess.add(resolvedDir);
    try {
      return await fn();
    } finally {
      heldInProcess.delete(resolvedDir);
    }
  } finally {
    if (acquiredDisk) {
      releaseLockFile(lockPath, token);
    }
    releaseQueue();
    if (asyncQueues.get(resolvedDir) === chained) {
      asyncQueues.delete(resolvedDir);
    }
  }
}
