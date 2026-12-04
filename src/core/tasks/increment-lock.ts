/**
 * Cross-process per-increment lockfile (`.lifecycle.lock`) that serializes
 * status transitions (`plan`, `start`, `pause`, `resume`) against task work
 * mutations (`task claim`, `task done`), preventing races such as a concurrent
 * `specweave plan` overwriting a `specweave task claim` promotion.
 *
 * Uses atomic `O_CREAT | O_EXCL` (`wx`) file creation with stale-lock recovery.
 *
 * @module core/tasks/increment-lock
 */

import * as fs from 'fs';
import * as path from 'path';

const LOCK_FILENAME = '.lifecycle.lock';
const DEFAULT_TIMEOUT_MS = 5_000;
const STALE_LOCK_MS = 30_000;
const RETRY_SLEEP_MS = 20;

const sleepArray = new Int32Array(new SharedArrayBuffer(4));

function sleepSync(ms: number): void {
  Atomics.wait(sleepArray, 0, 0, ms);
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

function isLockStale(lockPath: string, staleMs: number): boolean {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(lockPath);
  } catch {
    return false;
  }
  if (Date.now() - stat.mtimeMs > staleMs) return true;
  try {
    const raw = JSON.parse(fs.readFileSync(lockPath, 'utf-8')) as { pid?: unknown };
    if (typeof raw?.pid === 'number' && !isPidAlive(raw.pid)) {
      return true;
    }
  } catch {
    // Unparseable lockfile: only reclaim once old enough to avoid racing a writer.
    if (Date.now() - stat.mtimeMs > 1_000) return true;
  }
  return false;
}

export interface IncrementLockOptions {
  timeoutMs?: number;
  staleMs?: number;
}

/**
 * Run `fn` while holding `<incrementDir>/.lifecycle.lock`.
 * Re-entrant within the same process for the same directory.
 */
const heldInProcess = new Set<string>();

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
  const staleMs = opts.staleMs ?? STALE_LOCK_MS;
  const deadline = Date.now() + timeoutMs;
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const payload = JSON.stringify({ pid: process.pid, token, acquiredAt: new Date().toISOString() }) + '\n';

  let acquired = false;
  while (true) {
    try {
      const fd = fs.openSync(lockPath, 'wx', 0o600);
      try {
        fs.writeFileSync(fd, payload, 'utf-8');
      } finally {
        fs.closeSync(fd);
      }
      acquired = true;
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'EEXIST') throw err;
      if (isLockStale(lockPath, staleMs)) {
        try {
          fs.unlinkSync(lockPath);
          continue;
        } catch {
          // Another process reclaimed it first; retry.
        }
      }
      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for increment lifecycle lock: ${lockPath}`);
      }
      sleepSync(RETRY_SLEEP_MS);
    }
  }

  heldInProcess.add(resolvedDir);
  try {
    return fn();
  } finally {
    heldInProcess.delete(resolvedDir);
    if (acquired) {
      try {
        const current = fs.readFileSync(lockPath, 'utf-8');
        if (current.includes(token)) {
          fs.unlinkSync(lockPath);
        }
      } catch {
        // Already removed or unreadable; ignore.
      }
    }
  }
}
