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
import * as path from 'path';
import { execFileSync } from 'child_process';

export const DEFAULT_CI_IGNORE_CHECKS = ['claude-review', 'E2E Live (nightly)'];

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
      const normalized = rawPath.trim().replace(/^"|"$/g, '').replace(/\\/g, '/');
      if (!normalized.startsWith('.specweave/')) {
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
 * Accepts either a string[] (all repos) or Record<string, string[]> keyed by
 * `owner/repo`, repo folder basename, or `*`.
 */
export function readCiRequiredChecks(
  projectRoot: string,
  repoDir: string,
  githubRepo?: string
): string[] {
  const cleanList = (val: unknown): string[] =>
    Array.isArray(val)
      ? val.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim())
      : [];
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(projectRoot, '.specweave', 'config.json'), 'utf-8')) as {
      testing?: { ciProofChecks?: unknown };
    };
    const configured = raw.testing?.ciProofChecks;
    if (Array.isArray(configured)) return cleanList(configured);
    if (configured && typeof configured === 'object') {
      const map = configured as Record<string, unknown>;
      const repoBase = path.basename(path.resolve(repoDir));
      const ghBase = githubRepo ? githubRepo.split('/').pop() : undefined;
      for (const key of [githubRepo, ghBase, repoBase, '*']) {
        if (key && key in map) return cleanList(map[key]);
      }
    }
  } catch {
    // optional config
  }
  return [];
}

function readGitRepoState(repoDir: string): GitRepoState | undefined {
  try {
    const headSha = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: repoDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    }).trim();
    if (!/^[0-9a-f]{40}$/i.test(headSha)) return undefined;

    const statusOut = execFileSync('git', ['status', '--porcelain'], {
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

    return { headSha, clean: isWorkingTreeCleanForCiProof(statusOut), githubRepo };
  } catch {
    return undefined;
  }
}

interface RawChecksReceipt {
  ok?: unknown;
  exit?: unknown;
  exitCode?: unknown;
  sha?: unknown;
  head?: unknown;
  headSha?: unknown;
  cwd?: unknown;
  repoDir?: unknown;
  repo?: unknown;
  all?: unknown;
  kind?: unknown;
  commands?: unknown;
  url?: unknown;
}

/** Validate a checks-run JSON receipt against a clean repo HEAD. */
export function verifyChecksReceipt(
  receiptFile: string,
  repoDir: string,
  headSha: string,
  cmd: string,
  githubRepo?: string
): ExternalCheckProof | undefined {
  if (!fs.existsSync(receiptFile)) return undefined;
  let data: RawChecksReceipt;
  try {
    data = JSON.parse(fs.readFileSync(receiptFile, 'utf-8')) as RawChecksReceipt;
  } catch {
    return undefined;
  }
  const receiptSha =
    (typeof data.sha === 'string' && data.sha.trim()) ||
    (typeof data.headSha === 'string' && data.headSha.trim()) ||
    (typeof data.head === 'string' && data.head.trim()) ||
    '';
  if (!receiptSha || receiptSha.toLowerCase() !== headSha.toLowerCase()) return undefined;

  const passed =
    data.ok === true ||
    data.exit === 0 ||
    data.exitCode === 0;
  if (!passed) return undefined;

  const receiptCwd =
    (typeof data.cwd === 'string' && data.cwd.trim()) ||
    (typeof data.repoDir === 'string' && data.repoDir.trim()) ||
    undefined;
  const receiptRepo =
    typeof data.repo === 'string' && data.repo.trim() ? data.repo.trim() : undefined;

  // Bind the receipt to this repository via matching cwd or matching GitHub repo
  // (the latter supports receipts produced inside a clean verification copy).
  if (!receiptCwd && !receiptRepo) return undefined;
  let cwdMatches = false;
  if (receiptCwd) {
    try {
      cwdMatches = fs.realpathSync(receiptCwd) === fs.realpathSync(repoDir);
    } catch {
      cwdMatches = path.resolve(receiptCwd) === path.resolve(repoDir);
    }
  }
  const repoMatches = Boolean(
    receiptRepo && githubRepo && receiptRepo.toLowerCase() === githubRepo.toLowerCase()
  );
  if (receiptRepo && githubRepo && !repoMatches) return undefined;
  if (!cwdMatches && !repoMatches) return undefined;

  // Require explicit coverage: either `all: true` or a matching command entry.
  if (data.all !== true) {
    if (!Array.isArray(data.commands) || data.commands.length === 0) return undefined;
    const covered = data.commands.some((entry) => {
      if (typeof entry === 'string') return entry.trim() === cmd.trim();
      if (entry && typeof entry === 'object') {
        const obj = entry as { cmd?: unknown; command?: unknown; exit?: unknown; ok?: unknown };
        const entryCmd = typeof obj.cmd === 'string' ? obj.cmd : typeof obj.command === 'string' ? obj.command : '';
        const entryOk = obj.exit === 0 || obj.ok === true || (obj.exit === undefined && obj.ok === undefined);
        return entryCmd.trim() === cmd.trim() && entryOk;
      }
      return false;
    });
    if (!covered) return undefined;
  }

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
  const ignoreSet = new Set(ignoreChecks.map((s) => s.trim().toLowerCase()));
  const relevantRuns = checkRuns.filter((r) => !ignoreSet.has((r.name ?? '').trim().toLowerCase()));
  const relevantStatuses = (commitStatus?.statuses ?? []).filter(
    (s) => !ignoreSet.has((s.context ?? '').trim().toLowerCase())
  );

  if (relevantRuns.length === 0 && relevantStatuses.length === 0) return undefined;

  let passedCount = 0;
  let firstUrl: string | undefined;
  const succeededNames = new Set<string>();

  for (const run of relevantRuns) {
    if (run.status !== 'completed') return undefined;
    const conclusion = (run.conclusion ?? '').toLowerCase();
    if (conclusion === 'success' || conclusion === 'neutral' || conclusion === 'skipped') {
      if (conclusion === 'success') {
        passedCount++;
        if (run.name) succeededNames.add(run.name.trim().toLowerCase());
      }
      if (!firstUrl && run.html_url) firstUrl = run.html_url;
    } else {
      return undefined;
    }
  }

  for (const st of relevantStatuses) {
    const state = (st.state ?? '').toLowerCase();
    if (state === 'success') {
      passedCount++;
      if (st.context) succeededNames.add(st.context.trim().toLowerCase());
      if (!firstUrl && st.target_url) firstUrl = st.target_url;
    } else {
      return undefined;
    }
  }

  if (passedCount === 0) return undefined;

  for (const required of requiredChecks) {
    if (!succeededNames.has(required.trim().toLowerCase())) return undefined;
  }

  const url = firstUrl ?? `https://github.com/${repo}/commit/${sha}/checks`;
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
 * Create a per-verify-run proof resolver that caches git/GitHub checks per
 * repo directory so multiple `ownerCommands` in the same repo only query once.
 */
export function createOwnerProofResolver(): (input: OwnerProofInput) => ExternalCheckProof | undefined {
  const repoStateCache = new Map<string, GitRepoState | undefined>();
  const ciProofCache = new Map<string, ExternalCheckProof | undefined>();

  return (input: OwnerProofInput): ExternalCheckProof | undefined => {
    const resolvedDir = path.resolve(input.repoDir);
    if (!repoStateCache.has(resolvedDir)) {
      repoStateCache.set(resolvedDir, readGitRepoState(resolvedDir));
    }
    const state = repoStateCache.get(resolvedDir);
    if (!state || !state.clean) return undefined;

    // 1. Explicit or conventional checks-run receipt
    const candidateReceipts = [
      input.checksReceiptPath ? path.resolve(input.checksReceiptPath) : undefined,
      path.join(input.incrementDir, 'reports', 'checks-receipt.json'),
      path.join(resolvedDir, '.specweave', 'checks-receipt.json'),
    ].filter((p): p is string => Boolean(p));

    for (const receiptFile of candidateReceipts) {
      const proof = verifyChecksReceipt(
        receiptFile,
        resolvedDir,
        state.headSha,
        input.cmd,
        state.githubRepo
      );
      if (proof) return proof;
    }

    // 2. Green GitHub CI on the clean HEAD SHA
    if (!state.githubRepo) return undefined;
    const ignoreChecks = input.ignoreChecks ?? readCiIgnoreChecks(input.projectRoot);
    const requiredChecks =
      input.requiredChecks ?? readCiRequiredChecks(input.projectRoot, resolvedDir, state.githubRepo);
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
