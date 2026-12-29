/**
 * External proof for heavy `testing.ownerCommands` during `specweave verify`.
 *
 * Accepts either:
 *   1. A `specweave-studio checks run` receipt JSON matching the repo's clean
 *      `HEAD` SHA (and command/all coverage) with `ok: true` / `exit: 0`.
 *   2. Green GitHub CI on the owning repo's clean `HEAD` SHA via `gh api`,
 *      ignoring configured advisory checks (default: `claude-review`,
 *      `E2E Live (nightly)`).
 *
 * Returns `undefined` whenever the working tree is dirty, `HEAD` has no
 * passing checks, any non-ignored check failed/pending, or `gh` is unavailable
 * — in which case `verify-runner` falls back to running the command locally.
 *
 * @module core/tasks/ci-proof
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFileSync } from 'child_process';

export const DEFAULT_CI_IGNORE_CHECKS = ['claude-review', 'E2E Live (nightly)'];
export const CHECKS_RECEIPT_DIR_ENV = 'SPECWITHCODE_CHECKS_RECEIPT_DIR';

/** Default directory where `specweave-studio checks run` writes per-SHA receipts. */
export function defaultChecksReceiptDir(env: NodeJS.ProcessEnv = process.env): string {
  const override = env[CHECKS_RECEIPT_DIR_ENV]?.trim();
  if (override) return path.resolve(override);
  return path.join(os.homedir(), '.specwithcode', 'checks-receipts');
}

export interface ExternalCheckProof {
  kind: 'checks-receipt' | 'ci-proof';
  sha: string;
  repo?: string;
  url?: string;
  summary: string;
  checksPassed?: number;
  receiptPath?: string;
}

export interface OwnerProofInput {
  projectRoot: string;
  incrementDir: string;
  repoDir: string;
  cmd: string;
  checksReceiptPath?: string;
  ignoreChecks?: string[];
  requiredChecks?: string[];
}

interface GitRepoState {
  headSha: string;
  repoRoot: string;
  relativeCwd: string;
  clean: boolean;
  githubRepo?: string;
}

/** Parse `owner/repo` from an HTTPS or SSH GitHub remote URL. */
export function parseGithubOwnerRepo(remoteUrl: string): string | undefined {
  const trimmed = remoteUrl.trim();
  const httpsMatch = trimmed.match(/^https?:\/\/(?:[^@]+@)?github\.com\/([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i);
  if (httpsMatch) return `${httpsMatch[1]}/${httpsMatch[2]}`;
  const sshMatch = trimmed.match(/^(?:ssh:\/\/)?git@github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i);
  if (sshMatch) return `${sshMatch[1]}/${sshMatch[2]}`;
  return undefined;
}

/**
 * Check whether `git status --porcelain` output is clean for CI proof.
 * Changes confined to `.specweave/` (increment metadata, ledger, reports)
 * do not alter tested product code on `HEAD`; any other dirty/untracked file
 * invalidates CI proof and forces local verification.
 */
export function isWorkingTreeCleanForCiProof(statusPorcelain: string): boolean {
  const lines = statusPorcelain.split(/\r?\n/).filter((line) => line.trim().length > 0);
  for (const line of lines) {
    const filePart = line.slice(3).trim();
    const paths = filePart.includes(' -> ') ? filePart.split(' -> ') : [filePart];
    for (const rawPath of paths) {
      const normalized = rawPath.trim().replace(/^"|"$/g, '').replace(/\\/g, '/').replace(/\/+$/, '');
      if (normalized !== '.specweave' && !normalized.startsWith('.specweave/')) {
        return false;
      }
    }
  }
  return true;
}

/** Read optional `testing.ciIgnoreChecks` from `.specweave/config.json`. */
export function readCiIgnoreChecks(projectRoot: string): string[] {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(projectRoot, '.specweave', 'config.json'), 'utf-8')) as {
      testing?: { ciIgnoreChecks?: unknown };
    };
    const configured = raw.testing?.ciIgnoreChecks;
    if (Array.isArray(configured)) {
      return configured.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim());
    }
  } catch {
    // fallback to defaults
  }
  return [...DEFAULT_CI_IGNORE_CHECKS];
}

/**
 * Read optional `testing.ciProofChecks` from `.specweave/config.json`.
 *
 * Accepts:
 *   - `string[]`: required GitHub check names for all owner commands
 *   - `Record<repoKey, string[]>`: required check names per repo (`owner/repo`,
 *     project-relative repo path, repo basename, or `*`)
 *   - `Record<repoKey, Record<cmd | '*', string[]>>`: required check names per
 *     owner command inside a repo
 */
export function readCiRequiredChecks(
  projectRoot: string,
  repoDir: string,
  githubRepo?: string,
  cmd?: string
): string[] {
  const cleanList = (val: unknown): string[] =>
    Array.isArray(val)
      ? val.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim())
      : [];

  const extractForCommand = (entry: unknown): string[] => {
    if (Array.isArray(entry)) return cleanList(entry);
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const cmdMap = entry as Record<string, unknown>;
      const trimmedCmd = cmd?.trim();
      if (trimmedCmd && trimmedCmd in cmdMap) {
        return cleanList(cmdMap[trimmedCmd]);
      }
      if ('*' in cmdMap) {
        return cleanList(cmdMap['*']);
      }
    }
    return [];
  };

  try {
    const raw = JSON.parse(fs.readFileSync(path.join(projectRoot, '.specweave', 'config.json'), 'utf-8')) as {
      testing?: { ciProofChecks?: unknown };
    };
    const configured = raw.testing?.ciProofChecks;
    if (Array.isArray(configured)) return cleanList(configured);
    if (configured && typeof configured === 'object' && !Array.isArray(configured)) {
      const map = configured as Record<string, unknown>;
      const resolvedRepo = path.resolve(repoDir);
      const relRepo = path.relative(path.resolve(projectRoot), resolvedRepo).replace(/\\/g, '/');
      const repoBase = path.basename(resolvedRepo);
      const ghBase = githubRepo ? githubRepo.split('/').pop() : undefined;
      for (const key of [githubRepo, relRepo, ghBase, repoBase, '*']) {
        if (key && key in map) {
          return extractForCommand(map[key]);
        }
      }
    }
  } catch {
    // optional config
  }
  return [];
}

function canonicalPath(dir: string): string {
  try {
    return fs.realpathSync(dir);
  } catch {
    return path.resolve(dir);
  }
}

function normalizeRelativeCwd(raw: unknown): string | undefined | null {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string') return null;
  let normalized = raw.trim().replace(/\\/g, '/');
  while (normalized.startsWith('./')) normalized = normalized.slice(2);
  normalized = normalized.replace(/\/+$/, '');
  return normalized === '' ? '.' : normalized;
}

function computeRelativeCwd(repoRoot: string, repoDir: string): string {
  const rel = path.relative(canonicalPath(repoRoot), canonicalPath(repoDir)).replace(/\\/g, '/');
  return rel === '' ? '.' : rel;
}

/**
 * Parse a simple shell command string into exact argv tokens.
 * Returns `undefined` when shell metacharacters (pipes, chains, redirections,
 * subshells, unclosed quotes) are present so a single exec'd `argv` receipt
 * entry never matches a shell pipeline.
 */
export function tokenizeSimpleCommand(cmd: string): string[] | undefined {
  const tokens: string[] = [];
  let current = '';
  let inToken = false;
  let quote: "'" | '"' | null = null;

  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (quote === '"') {
      if (ch === '"') {
        quote = null;
      } else if (ch === '\\' && i + 1 < cmd.length) {
        const next = cmd[i + 1];
        if (next === '"' || next === '\\' || next === '$' || next === '`') {
          current += next;
          i++;
        } else {
          current += ch;
        }
      } else if (ch === '$' || ch === '`') {
        return undefined;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      inToken = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (ch === '\n' || ch === '\r') return undefined;
      if (inToken) {
        tokens.push(current);
        current = '';
        inToken = false;
      }
      continue;
    }
    if (ch === '\\' && i + 1 < cmd.length) {
      current += cmd[i + 1];
      inToken = true;
      i++;
      continue;
    }
    if (';|&><$`()'.includes(ch)) {
      return undefined;
    }
    current += ch;
    inToken = true;
  }

  if (quote !== null) return undefined;
  if (inToken) tokens.push(current);
  return tokens.length > 0 ? tokens : undefined;
}

export function readGitRepoState(repoDir: string): GitRepoState | undefined {
  try {
    const headSha = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: repoDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    }).trim();
    if (!/^[0-9a-f]{40}$/i.test(headSha)) return undefined;

    const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: repoDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    }).trim();
    if (!repoRoot) return undefined;

    const statusOut = execFileSync('git', ['status', '--porcelain=v1', '--untracked-files=all'], {
      cwd: repoDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    });

    let githubRepo: string | undefined;
    try {
      const origin = execFileSync('git', ['remote', 'get-url', 'origin'], {
        cwd: repoDir,
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 5000,
      }).trim();
      githubRepo = parseGithubOwnerRepo(origin);
    } catch {
      githubRepo = undefined;
    }

    return {
      headSha,
      repoRoot: canonicalPath(repoRoot),
      relativeCwd: computeRelativeCwd(repoRoot, repoDir),
      clean: isWorkingTreeCleanForCiProof(statusOut),
      githubRepo,
    };
  } catch {
    return undefined;
  }
}

interface RawChecksReceipt {
  ok?: unknown;
  passed?: unknown;
  status?: unknown;
  exit?: unknown;
  exitCode?: unknown;
  sha?: unknown;
  head?: unknown;
  headSha?: unknown;
  cwd?: unknown;
  runCwd?: unknown;
  repoDir?: unknown;
  repo?: unknown;
  all?: unknown;
  kind?: unknown;
  cmd?: unknown;
  command?: unknown;
  argv?: unknown;
  commands?: unknown;
  url?: unknown;
}

const PASSING_STATUS_VALUES = new Set(['pass', 'passed', 'success', 'ok']);

type OutcomeClass = 'pass' | 'fail' | 'missing';

/**
 * Classify an outcome object strictly. Rejects any failure, wrong type, or
 * contradictory combination (e.g. `{ ok: true, exit: 1 }`) as `'fail'`, and
 * distinguishes `'missing'` (no outcome fields) from `'pass'`.
 */
function classifyOutcome(obj: Record<string, unknown>): OutcomeClass {
  let sawField = false;

  if (obj.ok !== undefined) {
    sawField = true;
    if (typeof obj.ok !== 'boolean' || obj.ok !== true) return 'fail';
  }
  if (obj.passed !== undefined) {
    sawField = true;
    if (typeof obj.passed !== 'boolean' || obj.passed !== true) return 'fail';
  }
  if (obj.exit !== undefined) {
    sawField = true;
    if (typeof obj.exit !== 'number' || !Number.isFinite(obj.exit) || obj.exit !== 0) return 'fail';
  }
  if (obj.exitCode !== undefined) {
    sawField = true;
    if (typeof obj.exitCode !== 'number' || !Number.isFinite(obj.exitCode) || obj.exitCode !== 0) {
      return 'fail';
    }
  }
  if (obj.status !== undefined) {
    sawField = true;
    if (typeof obj.status !== 'string' || !PASSING_STATUS_VALUES.has(obj.status.trim().toLowerCase())) {
      return 'fail';
    }
  }

  return sawField ? 'pass' : 'missing';
}

function commandMatchesTarget(
  obj: Record<string, unknown>,
  targetCmd: string,
  targetTokens: string[] | undefined
): boolean {
  if (obj.argv !== undefined) {
    if (!Array.isArray(obj.argv) || obj.argv.length === 0) return false;
    if (!obj.argv.every((a): a is string => typeof a === 'string')) return false;
    if (!targetTokens) return false;
    return (
      obj.argv.length === targetTokens.length &&
      obj.argv.every((arg, index) => arg === targetTokens[index])
    );
  }
  const entryCmd =
    typeof obj.cmd === 'string'
      ? obj.cmd
      : typeof obj.command === 'string'
        ? obj.command
        : '';
  return entryCmd.trim() === targetCmd;
}

/** Validate a checks-run JSON receipt against a clean repo HEAD. */
export function verifyChecksReceipt(
  receiptFile: string,
  repoDir: string,
  headSha: string,
  cmd: string,
  githubRepo?: string,
  expectedRelativeCwd = '.',
  repoRoot?: string
): ExternalCheckProof | undefined {
  if (!fs.existsSync(receiptFile)) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(receiptFile, 'utf-8'));
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
  const data = parsed as RawChecksReceipt;

  const receiptSha =
    (typeof data.sha === 'string' && data.sha.trim()) ||
    (typeof data.headSha === 'string' && data.headSha.trim()) ||
    (typeof data.head === 'string' && data.head.trim()) ||
    '';
  if (!receiptSha || receiptSha.toLowerCase() !== headSha.toLowerCase()) return undefined;

  const receiptCwd =
    (typeof data.cwd === 'string' && data.cwd.trim()) ||
    (typeof data.repoDir === 'string' && data.repoDir.trim()) ||
    undefined;
  const receiptRepo =
    typeof data.repo === 'string' && data.repo.trim() ? data.repo.trim() : undefined;

  // Bind the receipt to this repository via matching cwd or matching GitHub repo
  // (the latter supports receipts produced inside a clean verification copy).
  if (!receiptCwd && !receiptRepo) return undefined;
  const canonDir = canonicalPath(repoDir);
  const canonRoot = repoRoot ? canonicalPath(repoRoot) : canonDir;
  let cwdMatches = false;
  let exactDirMatches = false;
  let receiptInsideRepoSubdir = false;
  if (receiptCwd) {
    const canonReceipt = canonicalPath(receiptCwd);
    exactDirMatches = canonReceipt === canonDir;
    cwdMatches = exactDirMatches || canonReceipt === canonRoot;
    receiptInsideRepoSubdir =
      canonReceipt !== canonRoot && canonReceipt.startsWith(canonRoot + path.sep);
  }
  const repoMatches = Boolean(
    receiptRepo && githubRepo && receiptRepo.toLowerCase() === githubRepo.toLowerCase()
  );
  if (receiptRepo && githubRepo && !repoMatches) return undefined;
  if (!cwdMatches && !repoMatches) return undefined;

  const normalizedExpectedRelCwd = normalizeRelativeCwd(expectedRelativeCwd) ?? '.';
  const topRunCwd = normalizeRelativeCwd(data.runCwd);
  if (topRunCwd === null) return undefined;
  // Without an explicit `runCwd`, never treat a legacy receipt as a wildcard
  // across subdirectories: a subdirectory command requires `receiptCwd` to
  // literally equal `repoDir`, and a root command rejects receipts recorded
  // inside a subdirectory of `repoRoot`.
  const legacyRunCwdMatches =
    normalizedExpectedRelCwd === '.'
      ? !receiptInsideRepoSubdir
      : exactDirMatches;
  const topRunCwdMatches =
    topRunCwd !== undefined ? topRunCwd === normalizedExpectedRelCwd : legacyRunCwdMatches;

  const targetCmd = cmd.trim();
  const targetTokens = tokenizeSimpleCommand(targetCmd);
  const topOutcome = classifyOutcome(data as Record<string, unknown>);

  let hasFailedAnyEntry = false;
  let hasUnrelatedFailedEntry = false;
  let matchingObjectPass = false;
  let matchingObjectInvalid = false;
  let matchingStringFound = false;

  if (data.commands !== undefined) {
    if (!Array.isArray(data.commands)) return undefined;
    for (const entry of data.commands) {
      if (typeof entry === 'string') {
        if (entry.trim() === targetCmd && topRunCwdMatches) {
          matchingStringFound = true;
        }
        continue;
      }
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        hasFailedAnyEntry = true;
        continue;
      }
      const obj = entry as Record<string, unknown>;
      const outcome = classifyOutcome(obj);
      const entryRunCwd = normalizeRelativeCwd(obj.runCwd);
      if (entryRunCwd === null) {
        hasFailedAnyEntry = true;
        continue;
      }
      const entryCwdMatches =
        entryRunCwd !== undefined
          ? entryRunCwd === normalizedExpectedRelCwd
          : topRunCwdMatches;
      const matchesTarget = entryCwdMatches && commandMatchesTarget(obj, targetCmd, targetTokens);
      if (matchesTarget) {
        if (outcome === 'pass') {
          matchingObjectPass = true;
        } else {
          // Reject both explicit failures and object entries with missing outcome fields.
          matchingObjectInvalid = true;
          hasFailedAnyEntry = true;
        }
      } else if (outcome === 'fail') {
        hasFailedAnyEntry = true;
        hasUnrelatedFailedEntry = true;
      }
    }
  }

  // A failing or incomplete matching entry always rejects, even if `all: true`
  // or a top-level `cmd` claims success.
  if (matchingObjectInvalid) return undefined;

  const topMatchesTarget =
    topRunCwdMatches &&
    (data.argv !== undefined || data.cmd !== undefined || data.command !== undefined) &&
    commandMatchesTarget(data as Record<string, unknown>, targetCmd, targetTokens);
  if (topMatchesTarget && topOutcome === 'fail') return undefined;

  let covered = false;
  if (data.all === true) {
    if (topOutcome !== 'pass' || hasFailedAnyEntry || !topRunCwdMatches) {
      return undefined;
    }
    covered = true;
  } else if (matchingObjectPass) {
    // Allow independent per-command proof when an unrelated command in the same
    // receipt failed, while rejecting contradictory top-level failures that have
    // no unrelated failed command to explain them.
    if (topOutcome === 'fail' && !hasUnrelatedFailedEntry) {
      return undefined;
    }
    covered = true;
  } else if (topMatchesTarget && topOutcome === 'pass') {
    covered = true;
  } else if (matchingStringFound && topOutcome === 'pass') {
    covered = true;
  }

  if (!covered) return undefined;

  return {
    kind: 'checks-receipt',
    sha: headSha,
    receiptPath: receiptFile,
    ...(typeof data.url === 'string' && data.url.trim() ? { url: data.url.trim() } : {}),
    summary: `Verified by checks-run receipt ${path.basename(receiptFile)} on clean HEAD ${headSha.slice(0, 12)}`,
  };
}

export interface GithubCheckRun {
  name?: string;
  status?: string;
  conclusion?: string | null;
  html_url?: string;
}

export interface GithubCommitStatus {
  state?: string;
  total_count?: number;
  statuses?: Array<{ context?: string; state?: string; target_url?: string }>;
}

/**
 * Evaluate GitHub check-runs and commit statuses for a SHA.
 * Requires explicit positive coverage (`requiredChecks.length > 0`) so an
 * unrelated green check (plus skipped test suites) can never falsely satisfy
 * an owner command. Every required check must complete with `success`.
 * Exported for deterministic unit testing without hitting the network.
 */
export function evaluateGithubChecks(
  repo: string,
  sha: string,
  checkRuns: GithubCheckRun[],
  commitStatus: GithubCommitStatus | undefined,
  ignoreChecks: string[] = DEFAULT_CI_IGNORE_CHECKS,
  requiredChecks: string[] = []
): ExternalCheckProof | undefined {
  const normalizedRequired = requiredChecks
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (normalizedRequired.length === 0) return undefined;

  const ignoreSet = new Set(ignoreChecks.map((s) => s.trim().toLowerCase()));
  const relevantRuns = checkRuns.filter((r) => !ignoreSet.has((r.name ?? '').trim().toLowerCase()));
  const relevantStatuses = (commitStatus?.statuses ?? []).filter(
    (s) => !ignoreSet.has((s.context ?? '').trim().toLowerCase())
  );

  if (relevantRuns.length === 0 && relevantStatuses.length === 0) return undefined;

  let passedCount = 0;
  // A missing URL still proves success. Preserve the first usable link for a
  // name when GitHub returns multiple runs or a matching commit status.
  const successes = new Map<string, string | undefined>();
  function recordSuccess(name?: string, url?: string): void {
    passedCount++;
    const key = name?.trim().toLowerCase();
    if (key && !successes.get(key)) successes.set(key, url?.trim() || undefined);
  }

  for (const run of relevantRuns) {
    if (run.status !== 'completed') return undefined;
    const conclusion = (run.conclusion ?? '').toLowerCase();
    if (conclusion === 'success') {
      recordSuccess(run.name, run.html_url);
    } else if (conclusion !== 'neutral' && conclusion !== 'skipped') {
      return undefined;
    }
  }

  for (const st of relevantStatuses) {
    const state = (st.state ?? '').toLowerCase();
    if (state !== 'success') return undefined;
    recordSuccess(st.context, st.target_url);
  }

  if (passedCount === 0) return undefined;

  let requiredUrl: string | undefined;
  for (const required of normalizedRequired) {
    const key = required.toLowerCase();
    if (!successes.has(key)) return undefined;
    requiredUrl ??= successes.get(key);
  }

  const url = requiredUrl ?? `https://github.com/${repo}/commit/${sha}/checks`;
  return {
    kind: 'ci-proof',
    sha,
    repo,
    url,
    checksPassed: passedCount,
    summary: `Verified by green GitHub CI on ${repo}@${sha.slice(0, 12)} (${passedCount} passing check${passedCount === 1 ? '' : 's'}): ${url}`,
  };
}

const MAX_CHECK_RUN_PAGES = 10;

function queryGithubCiProof(
  repo: string,
  sha: string,
  ignoreChecks: string[],
  requiredChecks: string[]
): ExternalCheckProof | undefined {
  try {
    const checkRuns: GithubCheckRun[] = [];
    let expectedTotal: number | undefined;
    for (let page = 1; page <= MAX_CHECK_RUN_PAGES; page++) {
      const runsRaw = execFileSync(
        'gh',
        ['api', `repos/${repo}/commits/${sha}/check-runs?per_page=100&page=${page}`],
        { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15_000 }
      );
      const parsedRuns = JSON.parse(runsRaw) as { total_count?: number; check_runs?: GithubCheckRun[] };
      const batch = Array.isArray(parsedRuns.check_runs) ? parsedRuns.check_runs : [];
      if (typeof parsedRuns.total_count === 'number') expectedTotal = parsedRuns.total_count;
      checkRuns.push(...batch);
      if (batch.length < 100 || (expectedTotal !== undefined && checkRuns.length >= expectedTotal)) {
        break;
      }
    }
    // Fail closed if GitHub reports more check-runs than we fetched.
    if (expectedTotal !== undefined && checkRuns.length < expectedTotal) {
      return undefined;
    }

    // Fail closed if the commit status endpoint cannot be read.
    const statusRaw = execFileSync(
      'gh',
      ['api', `repos/${repo}/commits/${sha}/status`],
      { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10_000 }
    );
    const commitStatus = JSON.parse(statusRaw) as GithubCommitStatus;

    return evaluateGithubChecks(repo, sha, checkRuns, commitStatus, ignoreChecks, requiredChecks);
  } catch {
    return undefined;
  }
}

/**
 * Create a per-verify-run proof resolver that checks live git state on every
 * lookup (so a prior local command mutating files or HEAD invalidates proof)
 * while deduplicating GitHub CI queries per unchanged clean `repo@headSha`.
 */
export function createOwnerProofResolver(): (input: OwnerProofInput) => ExternalCheckProof | undefined {
  const ciProofCache = new Map<string, ExternalCheckProof | undefined>();

  return (input: OwnerProofInput): ExternalCheckProof | undefined => {
    const resolvedDir = path.resolve(input.repoDir);
    const state = readGitRepoState(resolvedDir);
    if (!state || !state.clean) return undefined;

    // 1. Explicit or conventional checks-run receipt
    const candidateReceipts = [
      input.checksReceiptPath ? path.resolve(input.checksReceiptPath) : undefined,
      path.join(input.incrementDir, 'reports', 'checks-receipt.json'),
      path.join(resolvedDir, '.specweave', 'checks-receipt.json'),
      path.join(defaultChecksReceiptDir(), `${state.headSha}.json`),
    ].filter((p): p is string => Boolean(p));

    for (const receiptFile of candidateReceipts) {
      const proof = verifyChecksReceipt(
        receiptFile,
        resolvedDir,
        state.headSha,
        input.cmd,
        state.githubRepo,
        state.relativeCwd,
        state.repoRoot
      );
      if (proof) return proof;
    }

    // 2. Green GitHub CI on the clean HEAD SHA (requires explicit check coverage)
    if (!state.githubRepo) return undefined;
    const ignoreChecks = input.ignoreChecks ?? readCiIgnoreChecks(input.projectRoot);
    const requiredChecks =
      input.requiredChecks ??
      readCiRequiredChecks(input.projectRoot, resolvedDir, state.githubRepo, input.cmd);
    if (requiredChecks.length === 0) return undefined;
    const cacheKey = `${state.githubRepo}@${state.headSha}:${requiredChecks.join(',')}`;
    if (!ciProofCache.has(cacheKey)) {
      ciProofCache.set(
        cacheKey,
        queryGithubCiProof(state.githubRepo, state.headSha, ignoreChecks, requiredChecks)
      );
    }
    return ciProofCache.get(cacheKey);
  };
}
