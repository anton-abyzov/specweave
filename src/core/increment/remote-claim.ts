/**
 * Remote claim refs: the remote decides who owns an increment number.
 *
 * A claim is a parentless commit with the empty tree whose message is JSON
 * (`{v, number, id, uuid, machine, created}`), pushed create-only to
 * `<refPrefix>/<rootKey>/<NNNN>` with an empty lease. The first push wins; a
 * second push of a different commit is rejected (`stale info`). Custom refs
 * do not trigger GitHub Actions (probed December 8, 2026).
 *
 * Opt-in through `.specweave/config.json` `increment.numbering.remoteClaim`:
 *   off      - today's local allocation (default)
 *   auto     - claim when the remote answers; otherwise keep the number as
 *              `pending` and promote it later (`specweave ids sync`)
 *   required - fail when the claim cannot be made
 *
 * Every Git call here has a timeout, `GIT_TERMINAL_PROMPT=0` and BatchMode ssh.
 *
 * @module core/increment/remote-claim
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export type RemoteClaimMode = 'off' | 'auto' | 'required';

export interface NumberingConfig {
  remoteClaim: RemoteClaimMode;
  remote: string;
  refPrefix: string;
  timeoutMs: number;
  maxAttempts: number;
}

export const DEFAULT_NUMBERING: NumberingConfig = {
  remoteClaim: 'off', remote: 'origin', refPrefix: 'refs/specweave/ids', timeoutMs: 5000, maxAttempts: 20,
};

export interface ClaimMessage { v: 1; number: number; id: string; uuid: string; machine: string; created: string }

/** What a push or a listing told us about the remote. */
export type PushOutcome = 'claimed' | 'lost' | 'offline' | 'unsupported';

export function loadNumberingConfig(projectRoot: string): NumberingConfig {
  let raw: any = {};
  try { raw = JSON.parse(fs.readFileSync(path.join(projectRoot, '.specweave', 'config.json'), 'utf8'))?.increment?.numbering ?? {}; }
  catch { /* no config: defaults */ }
  const env = process.env.SPECWEAVE_REMOTE_CLAIM?.trim();
  const mode = (env || raw.remoteClaim) as string;
  return {
    remoteClaim: mode === 'auto' || mode === 'required' ? mode : 'off',
    remote: typeof raw.remote === 'string' && raw.remote ? raw.remote : DEFAULT_NUMBERING.remote,
    refPrefix: typeof raw.refPrefix === 'string' && raw.refPrefix.startsWith('refs/') ? raw.refPrefix.replace(/\/+$/, '') : DEFAULT_NUMBERING.refPrefix,
    timeoutMs: Number.isFinite(raw.timeoutMs) && raw.timeoutMs > 0 ? raw.timeoutMs : DEFAULT_NUMBERING.timeoutMs,
    maxAttempts: Number.isInteger(raw.maxAttempts) && raw.maxAttempts > 0 ? raw.maxAttempts : DEFAULT_NUMBERING.maxAttempts,
  };
}

interface GitResult { status: number | null; stdout: string; stderr: string; timedOut: boolean }

/** Git with a hard timeout and no prompts, for anything that talks to a remote. */
export function remoteGit(root: string, args: string[], timeoutMs: number, input?: string, extraEnv: NodeJS.ProcessEnv = {}): GitResult {
  const env: NodeJS.ProcessEnv = {
    ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never',
    GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? 'ssh -o BatchMode=yes -o ConnectTimeout=5', ...extraEnv,
  };
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX']) delete env[key];
  const run = spawnSync('git', ['-C', root, ...args], { env, input, encoding: 'utf8', timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024 });
  const timedOut = (run.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT' || (run.signal === 'SIGKILL' && run.status === null);
  return { status: run.status, stdout: run.stdout ?? '', stderr: run.stderr ?? '', timedOut };
}

export function claimRef(config: NumberingConfig, rootKey: string, number: string): string {
  return `${config.refPrefix}/${rootKey}/${number}`;
}

/**
 * Classify a failed push or listing. A lost race is only the answers that mean
 * "that ref already exists". Auth, protected refs, rulesets, hooks, bad ref
 * names and timeouts are offline or unsupported: never a lost race.
 */
export function classifyPushError(text: string, timedOut = false): PushOutcome {
  if (timedOut) return 'offline';
  const t = text.toLowerCase();
  if (/\[rejected\].*\((stale info|already exists|fetch first|non-fast-forward)\)/.test(t) || /\bstale info\b/.test(t)) return 'lost';
  // Two pushes racing for one ref: the loser's update finds the ref taken or locked.
  if (/cannot lock ref|reference already exists|incorrect old value|\[remote rejected\].*\((atomic transaction failed|failed to update ref|failed to lock)/.test(t)) return 'lost';
  if (/funny refname|invalid refname|protected|ruleset|hook declined|refusing to|not allowed|denied|deny|forbidden|\b40[13]\b|authentication failed|\[remote rejected\]/.test(t)) return 'unsupported';
  return 'offline';
}

/**
 * Claims on the remote, keyed by collision key (`0042`, `0657E`), plus the
 * highest number claimed. Suffixed siblings have their own claims.
 */
export function listRemoteClaims(root: string, config: NumberingConfig, rootKey: string): { ok: true; claims: Map<string, string>; max: number } | { ok: false; outcome: PushOutcome; message: string } {
  const prefix = `${config.refPrefix}/${rootKey}/`;
  const run = remoteGit(root, ['ls-remote', '--refs', config.remote, `${prefix}*`], config.timeoutMs);
  if (run.status !== 0 || run.timedOut) return { ok: false, outcome: classifyPushError(run.stderr, run.timedOut), message: (run.stderr || 'timed out').trim() };
  const claims = new Map<string, string>();
  let max = 0;
  for (const line of run.stdout.split('\n')) {
    const [sha, ref] = line.trim().split(/\s+/);
    if (!ref?.startsWith(prefix)) continue;
    const match = ref.slice(prefix.length).match(/^(\d+)([A-Za-z]?)$/);
    const number = match ? Number(match[1]) : 0;
    if (!match || !Number.isSafeInteger(number) || number < 1) continue;
    claims.set(claimKeyOf(number, match[2]), sha);
    max = Math.max(max, number);
  }
  return { ok: true, claims, max };
}

/** The claim key of a number and optional letter suffix: `0042`, `0657E`. */
export function claimKeyOf(number: number, suffix = ''): string {
  return `${String(number).padStart(4, '0')}${suffix.toUpperCase()}`;
}

/** A byte-identical claim commit for identical input: pinned author and dates. */
export function buildClaimCommit(root: string, claim: ClaimMessage): string {
  // `git mktree` with empty input writes the empty tree object.
  const tree = remoteGit(root, ['mktree'], 10000, '').stdout.trim();
  if (!tree) throw new Error('git mktree failed');
  const pinned = { GIT_AUTHOR_NAME: 'SpecWeave', GIT_AUTHOR_EMAIL: 'specweave@invalid', GIT_COMMITTER_NAME: 'SpecWeave', GIT_COMMITTER_EMAIL: 'specweave@invalid', GIT_AUTHOR_DATE: '2000-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2000-01-01T00:00:00Z' };
  const run = remoteGit(root, ['commit-tree', tree], 10000, JSON.stringify(claim) + '\n', pinned);
  if (run.status !== 0) throw new Error(`git commit-tree failed: ${run.stderr.trim()}`);
  return run.stdout.trim();
}

/** Create-only push of one claim. */
export function pushClaim(root: string, config: NumberingConfig, ref: string, sha: string): { outcome: PushOutcome; message: string } {
  const run = remoteGit(root, ['push', '--porcelain', '--no-verify', '--atomic', `--force-with-lease=${ref}:`, config.remote, `${sha}:${ref}`], config.timeoutMs);
  const text = `${run.stdout}\n${run.stderr}`;
  if (run.status === 0 && /^\*\s/m.test(run.stdout)) return { outcome: 'claimed', message: 'claimed' };
  if (run.status === 0 && /^=\s/m.test(run.stdout)) return { outcome: 'claimed', message: 'already ours' };
  return { outcome: classifyPushError(text, run.timedOut), message: text.trim() || 'timed out' };
}

/**
 * Read a claim by ref name (not by sha). `fetched: false` means the remote
 * could not be read, which is never evidence that someone else holds it.
 */
export function readClaim(root: string, config: NumberingConfig, ref: string): { fetched: boolean; claim: ClaimMessage | null } {
  // A private local ref per call: concurrent processes never share one.
  const local = `refs/specweave/fetched/${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const fetched = remoteGit(root, ['fetch', '-q', '--no-tags', '--no-write-fetch-head', config.remote, `+${ref}:${local}`], config.timeoutMs);
  if (fetched.status !== 0) {
    // A missing ref is an answer; a transport failure is not.
    const missing = /couldn't find remote ref|no such ref|not our ref/i.test(fetched.stderr);
    return { fetched: missing, claim: null };
  }
  try {
    const body = remoteGit(root, ['log', '-1', '--format=%B', local], 10000);
    try { return { fetched: true, claim: JSON.parse(body.stdout.trim()) as ClaimMessage }; } catch { return { fetched: true, claim: null }; }
  } finally {
    remoteGit(root, ['update-ref', '-d', local], 10000);
  }
}

export function machineName(): string {
  return process.env.SPECWEAVE_HOST?.trim() || os.hostname();
}

/** Sleep without async, for the retry jitter inside synchronous allocation. */
export function sleepMs(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
