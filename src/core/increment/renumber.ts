/**
 * Renumber increments that collide, and heal duplicates after a sync.
 *
 * Winner rule (deterministic, Git data first):
 *   1. a folder on `<remote>/<default>` beats one that is not;
 *      two on it: the earlier first-parent add on that ref wins;
 *   2. a folder on any remote-tracking ref beats a local-only one;
 *   3. a folder committed in HEAD beats an uncommitted one;
 *   4. the earlier `metadata.created`, then the lower uuid.
 * Only losers that exist on no remote ref are renamed by `--local-losers`
 * (the hook and sync mode). An upstream loser needs `--upstream` (exit 3 otherwise).
 * A loser that a live session or a fresh ledger claim still holds is deferred
 * (exit 2) to `.specweave/state/pending-renumbers.json`.
 *
 * @module core/increment/renumber
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { collisionKey, upstreamIncrements } from './duplicate-detector.js';
import { reserveIncrement } from './number-reservation.js';
import { formatIncrementNumber, parseIncrementId } from '../../utils/increment-id-validator.js';

const LIFECYCLES = ['', '_archive', '_abandoned', '_paused', '_backlog'];
const INCREMENTS = path.join('.specweave', 'increments');
const FRESH_MS = 30 * 60 * 1000;
const LOCK_TTL_MS = 5 * 60 * 1000;

export const RENUMBER_PROBE = 'renumber-v1';
export const EXIT_DEFERRED = 2;
export const EXIT_UPSTREAM_LOSER = 3;

export interface Member {
  name: string;
  lifecycle: string;
  dir: string;
  uuid: string | null;
  created: string | null;
  onDefault: boolean;
  addedAt: number;
  onRemote: boolean;
  inHead: boolean;
}

export interface DuplicateGroup { key: string; members: Member[]; winner: Member; losers: Member[] }

export interface RenumberOptions {
  dryRun?: boolean;
  force?: boolean;
  commit?: boolean;
  /** Target number; otherwise the allocator picks the next free one. */
  to?: string;
  /** Home folder that holds `.specweave/sessions` (tests). */
  home?: string;
  now?: Date;
  winner?: string;
}

export interface RenumberResult { from: string; to: string; status: 'renamed' | 'would-rename' | 'deferred'; reason?: string; winner?: string }

export interface FixOptions extends Omit<RenumberOptions, 'to' | 'winner'> { localLosers?: boolean; upstream?: boolean }
export interface FixResult { results: RenumberResult[]; upstreamLosers: Array<{ name: string; winner: string }>; exitCode: number }

function git(root: string, args: string[]): string {
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX']) delete env[key];
  return execFileSync('git', ['-C', root, ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000, maxBuffer: 256 * 1024 * 1024 }).trim();
}

function isGitRepo(root: string): boolean {
  try { git(root, ['rev-parse', '--git-dir']); return true; } catch { return false; }
}

function readMetadata(dir: string): Record<string, unknown> | null {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'metadata.json'), 'utf8')); } catch { return null; }
}

function defaultRemoteRef(root: string): string | null {
  try { return git(root, ['symbolic-ref', '-q', 'refs/remotes/origin/HEAD']); } catch { /* not set */ }
  for (const ref of ['refs/remotes/origin/main', 'refs/remotes/origin/develop', 'refs/remotes/origin/master']) {
    try { git(root, ['rev-parse', '-q', '--verify', ref]); return ref; } catch { /* absent */ }
  }
  return null;
}

/** Working-tree increments grouped by collision key, with one winner each. */
export function findDuplicateGroups(root: string): DuplicateGroup[] {
  const byKey = new Map<string, Member[]>();
  for (const lifecycle of LIFECYCLES) {
    let names: string[];
    try { names = fs.readdirSync(path.join(root, INCREMENTS, lifecycle)); } catch { continue; }
    for (const name of names) {
      const key = collisionKey(name);
      const dir = path.join(root, INCREMENTS, lifecycle, name);
      if (!key || !fs.statSync(dir).isDirectory()) continue;
      const meta = readMetadata(dir);
      const member: Member = {
        name, lifecycle, dir,
        uuid: typeof meta?.uuid === 'string' ? meta.uuid.toLowerCase() : null,
        created: typeof meta?.created === 'string' ? meta.created : null,
        onDefault: false, addedAt: Number.POSITIVE_INFINITY, onRemote: false, inHead: false,
      };
      byKey.set(key, [...(byKey.get(key) ?? []), member]);
    }
  }
  const candidates = [...byKey].filter(([, members]) => new Set(members.map((m) => m.uuid ?? m.name)).size > 1);
  if (candidates.length === 0) return [];
  if (isGitRepo(root)) {
    const head = new Set(upstreamIncrements(root, { remotes: false }).map((e) => e.name));
    const remote = new Set(upstreamIncrements(root, { head: false }).map((e) => e.name));
    const defaultRef = defaultRemoteRef(root);
    const onDefault = new Set(defaultRef ? upstreamIncrements(root, { head: false, remotes: false, extraRefs: [defaultRef] }).map((e) => e.name) : []);
    const prefix = git(root, ['rev-parse', '--show-prefix']);
    for (const [, members] of candidates) {
      for (const member of members) {
        member.inHead = head.has(member.name);
        member.onRemote = remote.has(member.name);
        member.onDefault = onDefault.has(member.name);
        if (member.onDefault && defaultRef) {
          const rel = `${prefix}${INCREMENTS}/${member.lifecycle ? member.lifecycle + '/' : ''}${member.name}`;
          const times = git(root, ['log', '--first-parent', '--diff-filter=A', '--format=%ct', defaultRef, '--', rel]).split('\n').filter(Boolean);
          if (times.length > 0) member.addedAt = Number(times[times.length - 1]);
        }
      }
    }
  }
  return candidates.map(([key, members]) => {
    // Several folders of one uuid are one increment; keep one representative.
    const distinct = [...new Map(members.map((m) => [m.uuid ?? m.name, m])).values()];
    const sorted = [...distinct].sort(compareMembers);
    return { key, members, winner: sorted[0], losers: sorted.slice(1) };
  });
}

export function compareMembers(a: Member, b: Member): number {
  return Number(b.onDefault) - Number(a.onDefault)
    || a.addedAt - b.addedAt
    || Number(b.onRemote) - Number(a.onRemote)
    || Number(b.inHead) - Number(a.inHead)
    || (Date.parse(a.created ?? '') || Number.POSITIVE_INFINITY) - (Date.parse(b.created ?? '') || Number.POSITIVE_INFINITY)
    || (a.uuid ?? a.name).localeCompare(b.uuid ?? b.name);
}

function lockFile(root: string): string {
  if (isGitRepo(root)) return path.join(path.resolve(root, git(root, ['rev-parse', '--git-common-dir'])), 'specweave', 'renumber.lock');
  return path.join(root, '.specweave', 'state', 'renumber.lock');
}

function withLock<T>(root: string, fn: () => T): T {
  const file = lockFile(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (let attempt = 0; ; attempt++) {
    try {
      const fd = fs.openSync(file, 'wx', 0o600);
      fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, host: os.hostname(), at: new Date().toISOString() }));
      fs.closeSync(fd);
      break;
    } catch (error: any) {
      if (error.code !== 'EEXIST') throw error;
      let stale = false;
      try {
        const held = JSON.parse(fs.readFileSync(file, 'utf8'));
        const old = Date.now() - Date.parse(held.at) > LOCK_TTL_MS;
        let dead = false;
        if (held.host === os.hostname()) { try { process.kill(held.pid, 0); } catch (e: any) { dead = e.code === 'ESRCH'; } }
        stale = old || dead;
      } catch { stale = true; }
      if (stale) { fs.rmSync(file, { force: true }); continue; }
      if (attempt >= 50) throw new Error(`renumber is locked by another process (${file})`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
  try { return fn(); } finally { fs.rmSync(file, { force: true }); }
}

/** Why the increment must not be renamed now, or null when nothing holds it. */
export function liveWriter(root: string, dir: string, options: { home?: string; now?: Date } = {}): string | null {
  const now = (options.now ?? new Date()).getTime();
  const id = path.basename(dir);
  const sessions = path.join(options.home ?? os.homedir(), '.specweave', 'sessions');
  let files: string[] = [];
  try { files = fs.readdirSync(sessions).filter((f) => f.endsWith('.json')); } catch { /* none */ }
  const realRoot = fs.realpathSync(root);
  for (const file of files) {
    try {
      const marker = JSON.parse(fs.readFileSync(path.join(sessions, file), 'utf8'));
      if (marker.incrementId !== id || now - Date.parse(marker.at) > FRESH_MS) continue;
      let markerRoot = marker.root;
      try { markerRoot = fs.realpathSync(marker.root); } catch { /* moved */ }
      if (markerRoot === realRoot) return `work session ${marker.sessionId} touched it at ${marker.at}`;
    } catch { /* unreadable marker */ }
  }
  let lines: string[] = [];
  try { lines = fs.readFileSync(path.join(dir, 'ledger.jsonl'), 'utf8').split('\n'); } catch { /* no ledger */ }
  const last = new Map<string, { e: string; at: string; by: string }>();
  for (const line of lines) {
    try { const ev = JSON.parse(line); if (ev.t && ev.t !== '*' && ev.e) last.set(ev.t, ev); } catch { /* skip */ }
  }
  for (const [task, ev] of last) {
    if (ev.e === 'claim' && now - Date.parse(ev.at) <= FRESH_MS) return `${task} claimed by ${ev.by} at ${ev.at}`;
  }
  return null;
}

function pendingFile(root: string): string { return path.join(root, '.specweave', 'state', 'pending-renumbers.json'); }

function recordPending(root: string, entry: { id: string; reason: string } | null, clear?: string): void {
  const file = pendingFile(root);
  let list: Array<{ id: string; reason: string; at: string }> = [];
  try { list = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* none */ }
  list = list.filter((item) => item.id !== (entry?.id ?? clear));
  if (entry) list.push({ ...entry, at: new Date().toISOString() });
  if (list.length === 0 && !fs.existsSync(file)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(list, null, 2) + '\n');
}

function isTracked(root: string, dir: string): boolean {
  if (!isGitRepo(root)) return false;
  try { return git(root, ['ls-files', '--', path.relative(root, dir)]).length > 0; } catch { return false; }
}

function rewriteText(dir: string, from: string, to: string): void {
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop()!;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const file = path.join(current, entry.name);
      if (entry.isDirectory()) { stack.push(file); continue; }
      if (!/\.(md|json|ya?ml|txt)$/.test(entry.name) || entry.name === 'metadata.json') continue;
      const text = fs.readFileSync(file, 'utf8');
      if (text.includes(from)) fs.writeFileSync(file, text.split(from).join(to));
    }
  }
}

function updateSessionMarkers(root: string, from: string, to: string, home?: string): void {
  const sessions = path.join(home ?? os.homedir(), '.specweave', 'sessions');
  let files: string[] = [];
  try { files = fs.readdirSync(sessions).filter((f) => f.endsWith('.json')); } catch { return; }
  const realRoot = fs.realpathSync(root);
  for (const file of files) {
    const full = path.join(sessions, file);
    try {
      const marker = JSON.parse(fs.readFileSync(full, 'utf8'));
      let markerRoot = marker.root;
      try { markerRoot = fs.realpathSync(marker.root); } catch { /* moved */ }
      if (marker.incrementId === from && markerRoot === realRoot) {
        fs.writeFileSync(full, JSON.stringify({ ...marker, incrementId: to }, null, 2) + '\n');
      }
    } catch { /* unreadable marker */ }
  }
}

function locate(root: string, id: string): string | null {
  for (const lifecycle of LIFECYCLES) {
    const dir = path.join(root, INCREMENTS, lifecycle, id);
    if (fs.existsSync(path.join(dir))) return dir;
  }
  return null;
}

/** Rename one increment to a freshly allocated number (never a hand-picked one). */
export function renumberIncrement(root: string, id: string, options: RenumberOptions = {}): RenumberResult {
  return withLock(root, () => renumberUnlocked(root, id, options));
}

function renumberUnlocked(root: string, id: string, options: RenumberOptions): RenumberResult {
  const dir = locate(root, id);
  const parsed = parseIncrementId(id, { allowLegacy: true });
  if (!dir || !parsed) throw new Error(`No increment folder named ${id}`);
  if (!options.force) {
    const holder = liveWriter(root, dir, options);
    if (holder) {
      if (!options.dryRun) recordPending(root, { id, reason: holder });
      return { from: id, to: '', status: 'deferred', reason: holder, winner: options.winner };
    }
  }
  if (options.dryRun) return { from: id, to: '(next free number)', status: 'would-rename', winner: options.winner };
  // Claim the new number with the increment's own uuid, so a remote claim matches its metadata.
  const keepUuid = (() => { const u = readMetadata(dir)?.uuid; return typeof u === 'string' && u ? u : undefined; })();
  const reservation = options.to
    ? reserveIncrement(root, { id: `${formatIncrementNumber(Number(options.to))}${parsed.suffix}-${parsed.name}`, uuid: keepUuid })
    : reserveIncrement(root, { name: parsed.name, suffix: parsed.suffix, uuid: keepUuid });
  const to = reservation.id;
  const target = path.join(path.dirname(dir), to);
  if (fs.existsSync(target)) throw new Error(`Target ${target} already exists`);
  const tracked = isTracked(root, dir);
  if (tracked) git(root, ['mv', path.relative(root, dir), path.relative(root, target)]);
  if (fs.existsSync(dir)) fs.renameSync(dir, target);
  const metaFile = path.join(target, 'metadata.json');
  const meta = readMetadata(target) ?? {};
  const previous = Array.isArray(meta.previousIds) ? (meta.previousIds as string[]) : [];
  const updated = { ...meta, id: to, uuid: meta.uuid ?? reservation.uuid, previousIds: previous.includes(id) ? previous : [...previous, id] };
  fs.writeFileSync(metaFile, JSON.stringify(updated, null, 2) + '\n');
  rewriteText(target, id, to);
  const note = `renumbered from ${id} to ${to}${options.winner ? ` (lost to ${options.winner})` : ''}`;
  fs.appendFileSync(path.join(target, 'ledger.jsonl'), JSON.stringify({ t: '*', e: 'note', by: process.env.SPECWEAVE_AGENT?.trim() || `cli@${os.hostname()}`, at: new Date().toISOString(), note }) + '\n');
  updateSessionMarkers(root, id, to, options.home);
  recordPending(root, null, id);
  // A tracked folder was moved in the index: stage the rewritten files too, so the
  // index never holds the old id under the new name.
  if (tracked && !options.commit) git(root, ['add', '-A', '--', path.relative(root, target)]);
  if (options.commit && isGitRepo(root)) {
    const rel = path.relative(root, target);
    git(root, ['add', '-A', '--', rel]);
    const paths = [rel, ...(isTracked(root, dir) || gitHasPath(root, dir) ? [path.relative(root, dir)] : [])];
    git(root, ['commit', '-q', '--no-verify', '-m', `Renumber ${id} to ${to}${options.winner ? ` (lost to ${options.winner})` : ''}`, '--', ...paths]);
  }
  return { from: id, to, status: 'renamed', winner: options.winner };
}

function gitHasPath(root: string, dir: string): boolean {
  try { return git(root, ['ls-tree', '-d', '--name-only', 'HEAD', '--', path.relative(root, dir)]).length > 0; } catch { return false; }
}

/** Heal every duplicate group: rename losers within the allowed scope. */
export function fixDuplicates(root: string, options: FixOptions = {}): FixResult {
  return withLock(root, () => {
    const results: RenumberResult[] = [];
    const upstreamLosers: FixResult['upstreamLosers'] = [];
    for (const group of findDuplicateGroups(root)) {
      for (const loser of group.losers) {
        const upstreamLoser = loser.onRemote;
        if (upstreamLoser && !options.upstream) { upstreamLosers.push({ name: loser.name, winner: group.winner.name }); continue; }
        if (!upstreamLoser && options.localLosers === false) continue;
        results.push(renumberUnlocked(root, loser.name, { ...options, winner: group.winner.name }));
      }
    }
    const deferred = results.some((r) => r.status === 'deferred');
    return { results, upstreamLosers, exitCode: deferred ? EXIT_DEFERRED : upstreamLosers.length > 0 ? EXIT_UPSTREAM_LOSER : 0 };
  });
}

/** Record past renames from Git history in `metadata.previousIds`. */
export function backfillAliases(root: string, options: { dryRun?: boolean } = {}): Array<{ id: string; previous: string }> {
  const prefix = git(root, ['rev-parse', '--show-prefix']);
  const log = git(root, ['log', '--diff-filter=R', '-M', '--name-status', '--format=', '--', INCREMENTS]);
  const pairs = new Map<string, string>();
  const folderOf = (file: string) => {
    const rel = file.startsWith(prefix) ? file.slice(prefix.length) : file;
    const parts = rel.split('/');
    if (parts[0] !== '.specweave' || parts[1] !== 'increments') return null;
    const name = LIFECYCLES.includes(parts[2]) ? parts[3] : parts[2];
    return parseIncrementId(name ?? '', { allowLegacy: true }) ? name : null;
  };
  for (const line of log.split('\n')) {
    const [status, from, to] = line.split('\t');
    if (!status?.startsWith('R') || !from || !to) continue;
    const a = folderOf(from), b = folderOf(to);
    if (a && b && a !== b && collisionKey(a) !== collisionKey(b)) pairs.set(`${a}\0${b}`, b);
  }
  const added: Array<{ id: string; previous: string }> = [];
  for (const key of pairs.keys()) {
    const [previous, id] = key.split('\0');
    const dir = locate(root, id);
    if (!dir) continue;
    const meta = readMetadata(dir);
    if (!meta) continue;
    const list = Array.isArray(meta.previousIds) ? (meta.previousIds as string[]) : [];
    if (list.includes(previous)) continue;
    added.push({ id, previous });
    if (!options.dryRun) fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ ...meta, previousIds: [...list, previous] }, null, 2) + '\n');
  }
  return added;
}
