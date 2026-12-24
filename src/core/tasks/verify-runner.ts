/**
 * Verify runner — `specweave verify [id]`.
 *
 * Runs the project's verification commands (config `testing.commands[]`, else
 * auto-detected from package.json scripts test → lint → build, Cargo, pytest,
 * go), collects the AC table from spec.md and the ledger summary, and writes
 * `reports/verify.md` + `reports/verify.json`. `verify.json.ok` is the single
 * closure gate consulted by `specweave complete`.
 *
 * @module core/tasks/verify-runner
 */

import * as fs from 'fs';
import * as path from 'path';
import { runShell, MAX_TIMEOUT_MS } from './run-shell.js';
import { loadTaskBoard, renderBoardTable, type TaskBoard } from './task-board.js';
import { acCloses, deriveAcAcceptance, type AcAcceptance, type AcAcceptanceEntry, type AcWaiver } from './accepted-skip.js';
import { readStrictClose, resolveOwnerChecks, type ScopedCheck } from './strict-close.js';
import { createOwnerProofResolver, type ExternalCheckProof, type OwnerProofInput } from './ci-proof.js';
import { lintSpecAcs, MAX_RECOMMENDED_ACS, type AcLintWarning } from './spec-ac-lint.js';
import type { AcceptedSkip } from './ledger.js';

export interface VerifyCommandResult {
  cmd: string;
  cwd?: string;
  source?: string;
  exit: number;
  tail: string;
  ms: number;
  proof?: ExternalCheckProof;
}

export interface VerifyReport {
  /**
   * Ready to close: every verification command exited 0 AND every acceptance
   * criterion in spec.md is met or skipped-accepted. Consulted by the closure gate.
   */
  ok: boolean;
  /** Commands and all other criteria passed. Recheck proof against the current ledger at close. */
  onlyMissingProof?: boolean;
  ranAt: string;
  increment: string;
  commands: Array<{ cmd: string; exit: number; cwd?: string; source?: string; proof?: ExternalCheckProof }>;
  strictClose?: { errors: string[] };
  /** Non-blocking warnings about AC count (> 8) or delivery-ceremony ACs. */
  acWarnings?: AcLintWarning[];
  /**
   * `done` counts met ACs (mixed ones included, since their tasks met them);
   * accepted skips never add to it. `skippedAccepted` counts ACs closed only
   * by accepted skips, `mixed` the met ACs that also carry one.
   */
  acs: { total: number; done: number; skippedAccepted?: number; mixed?: number; items?: VerifyAcItem[] };
  tasks: { total: number; done: number; skipped: number; open: number };
  /** Skipped tasks with the mandatory reason from `specweave task skip`. */
  skipped: Array<{ id: string; by?: string; reason?: string }>;
  /** Every accepted skip in the ledger, oldest first (`specweave ac accept-skip`). */
  acceptedSkips?: AcceptedSkip[];
  /** Ledger lines that could not be parsed (BOM/CRLF are tolerated; this counts real junk). */
  ledgerMalformed: number;
  /** Why verify passed with no commands to run (`specweave verify --reason`). */
  reason?: string;
}

/** Message (and verify.md line) when there is nothing to run. */
export const NO_COMMANDS_MESSAGE = 'no test commands configured';

/**
 * One AC in verify.json: whether it counts as done for the close gate, how
 * that was decided, and the tasks that cite it with their ledger status.
 * Readers use it to trace an AC to its tasks; `done` is declared status, not
 * proof that a test exercised it.
 */
export interface VerifyAcItem {
  id: string;
  done: boolean;
  via: 'checkbox' | 'ledger' | 'none';
  tasks: Array<{ id: string; status: string }>;
  /** met | mixed | skipped-accepted | open (core/tasks/accepted-skip.ts). */
  acceptance: AcAcceptance;
  /** Accepted skips recorded for this AC; never verification. */
  waivers: AcWaiver[];
  /** Skipped-accepted although no task cites the AC; check nothing cites it in another form. */
  uncovered?: boolean;
}

export interface AcEntry {
  proof?: 'live';
  id: string;
  done: boolean;
  text: string;
  /** How `done` was decided: ticked in spec.md, or every covering task is done in the ledger. */
  via?: 'checkbox' | 'ledger';
  /** Tasks that cite this AC, with their ledger status (set by deriveAcStatus). */
  tasks?: Array<{ id: string; status: string }>;
}

/** One-line human summary of open ACs, or undefined when nothing is open. */
export function describeUncheckedAcs(acs: { total: number; done: number; skippedAccepted?: number }): string | undefined {
  const open = acs.total - acs.done - (acs.skippedAccepted ?? 0);
  if (!Number.isFinite(open) || open <= 0) return undefined;
  return `${open} of ${acs.total} acceptance criteria not met (tick them in spec.md, or finish the tasks that cover them)`;
}

/** The ACs declared in an increment's spec.md (empty when there is none). */
export function readSpecAcs(incrementDir: string): AcEntry[] {
  const specPath = path.join(incrementDir, 'spec.md');
  try {
    return parseSpecAcs(fs.readFileSync(specPath, 'utf-8'));
  } catch {
    return [];
  }
}

/**
 * Whether spec.md declares any AC at all, ticked, unticked or as a plain
 * `- AC-US1-01 — …` bullet (older specs). The no-AC close gate uses this, so
 * bullet-style specs are not mistaken for specs without a definition of done.
 */
export function specDeclaresAcs(incrementDir: string): boolean {
  return readSpecAcs(incrementDir).length > 0;
}

/**
 * Derive AC completion from the ledger: an AC is met when it is ticked in
 * spec.md, or when at least one task covers it and every task covering it is
 * done or skipped with at least one done. Nobody has to tick checkboxes by
 * hand at close; a ticked box still counts, so hand-verified ACs keep working.
 */
export function deriveAcStatus(acs: AcEntry[], board: TaskBoard): AcEntry[] {
  return acs.map((a) => {
    const covering = board.tasks.filter((t) => (t.acs ?? []).includes(a.id));
    const tasks = covering.map((t) => ({ id: t.id, status: t.state.status }));
    if (a.proof === 'live') {
      const done = board.fold.liveProofs?.some(p => p.t.toUpperCase() === a.id.toUpperCase()) ?? false;
      return { ...a, done, via: done ? 'ledger' as const : undefined, tasks };
    }
    if (a.done) return { ...a, via: 'checkbox', tasks };
    const terminal = covering.every((t) => t.state.status === 'done' || t.state.status === 'skipped');
    const anyDone = covering.some((t) => t.state.status === 'done');
    return covering.length > 0 && terminal && anyDone ? { ...a, done: true, via: 'ledger', tasks } : { ...a, tasks };
  });
}

/** Parse checkbox and legacy plain-bullet criteria from spec.md. */
export function parseSpecAcs(specContent: string): AcEntry[] {
  const acs: AcEntry[] = [];
  const re = /^\s*[-*]\s+(?:\[([ xX])\]\s+)?\*{0,2}(AC-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)\*{0,2}(?:\s+(?:\([^()]*\)\s+)?(\[live\])\*{0,2})?(?::|\s+[—–-])?\s*(.*)$/;
  for (const line of specContent.split(/\r?\n/)) {
    const m = line.match(re);
    if (m) acs.push({ id: m[2], done: !m[3] && m[1]?.toLowerCase() === 'x', text: m[4].trim(),
      ...(m[3] ? { proof: 'live' as const } : {}) });
  }
  return acs;
}

/** Verification commands: config `testing.commands` first, then stack auto-detection. */
export function detectVerifyCommands(projectRoot: string): { commands: string[]; source: string } {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(projectRoot, '.specweave', 'config.json'), 'utf-8')) as {
      testing?: { commands?: unknown };
    };
    const c = cfg.testing?.commands;
    if (Array.isArray(c) && c.every((x) => typeof x === 'string') && c.length > 0) {
      return { commands: c as string[], source: 'config testing.commands' };
    }
  } catch {
    // no config → auto-detect
  }

  const pkgPath = path.join(projectRoot, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { scripts?: Record<string, string> };
      const scripts = pkg.scripts ?? {};
      const commands = ['test', 'lint', 'build'].filter((s) => typeof scripts[s] === 'string' && scripts[s].trim()).map((s) => `npm run ${s}`);
      if (commands.length) return { commands, source: 'package.json scripts' };
    } catch {
      // fallthrough
    }
  }
  if (fs.existsSync(path.join(projectRoot, 'Cargo.toml'))) return { commands: ['cargo test'], source: 'Cargo.toml' };
  if (['pyproject.toml', 'pytest.ini', 'setup.py', 'setup.cfg'].some((f) => fs.existsSync(path.join(projectRoot, f)))) {
    return { commands: ['pytest'], source: 'python project' };
  }
  if (fs.existsSync(path.join(projectRoot, 'go.mod'))) return { commands: ['go test ./...'], source: 'go.mod' };
  return { commands: [], source: 'none detected' };
}

/** Default limit per verification command when nothing sets one. */
export const DEFAULT_COMMAND_TIMEOUT_MINUTES = 20;

/**
 * Per-command limit from config `testing.commandTimeoutMinutes`, in
 * milliseconds (at most {@link MAX_TIMEOUT_MS}); the default when unset, not
 * a positive number or unreadable.
 */
export function readCommandTimeoutMs(projectRoot: string): number {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(projectRoot, '.specweave', 'config.json'), 'utf-8')) as {
      testing?: { commandTimeoutMinutes?: unknown };
    };
    const m = cfg.testing?.commandTimeoutMinutes;
    if (typeof m === 'number' && Number.isFinite(m) && m > 0) return Math.min(Math.round(m * 60_000), MAX_TIMEOUT_MS);
  } catch {
    // no config → default
  }
  return DEFAULT_COMMAND_TIMEOUT_MINUTES * 60_000;
}

export interface RunVerifyOptions {
  /** Override the command list (tests). */
  commands?: string[];
  /** Limit per command; defaults to config `testing.commandTimeoutMinutes`, else 20 minutes. */
  timeoutMs?: number;
  leaseHours?: number;
  onCommand?: (cmd: string) => void;
  /** Accept an empty command list; recorded in verify.json as `reason`. */
  reason?: string;
  /** Accept green GitHub CI or checks-run receipts for heavy `ownerCommands` (default true). */
  ciProof?: boolean;
  /** Optional path to a `specweave-studio checks run` receipt JSON. */
  checksReceiptPath?: string;
  /** Injectable proof lookup for deterministic tests. */
  resolveOwnerProof?: (input: OwnerProofInput) => ExternalCheckProof | undefined;
}

export interface RunVerifyResult {
  report: VerifyReport;
  results: VerifyCommandResult[];
  acs: AcAcceptanceEntry[];
  board: TaskBoard;
  source: string;
  mdPath: string;
  jsonPath: string;
}

export async function runVerify(projectRoot: string, incrementId: string, incrementDir: string, opts: RunVerifyOptions = {}): Promise<RunVerifyResult> {
  const strict = readStrictClose(projectRoot);
  const detected = !strict && opts.commands ? { commands: opts.commands, source: 'explicit' } : detectVerifyCommands(projectRoot);
  const owners = strict ? resolveOwnerChecks(projectRoot, loadTaskBoard(incrementDir), strict) : undefined;
  const checks: ScopedCheck[] = detected.commands.map((cmd) => ({ cmd, cwd: '.', source: detected.source }));
  checks.push(...(owners?.checks ?? []));
  if (strict) checks.push(...(opts.commands ?? []).map((cmd) => ({ cmd, cwd: '.', source: 'explicit' })));
  const timeoutMs = opts.timeoutMs ?? readCommandTimeoutMs(projectRoot);
  const allowCiProof = opts.ciProof !== false;
  const resolveProof = allowCiProof ? (opts.resolveOwnerProof ?? createOwnerProofResolver()) : undefined;
  const results: VerifyCommandResult[] = [];
  for (const { cmd, cwd, source } of checks) {
    const resolvedCwd = path.resolve(projectRoot, cwd);
    if (resolveProof && (source === 'config testing.ownerCommands' || source.startsWith('owner:'))) {
      const proof = resolveProof({
        projectRoot,
        incrementDir,
        repoDir: resolvedCwd,
        cmd,
        checksReceiptPath: opts.checksReceiptPath,
      });
      if (proof) {
        opts.onCommand?.(`${cmd} [${proof.kind}]`);
        results.push({
          cmd,
          cwd,
          ...(strict ? { source } : {}),
          exit: 0,
          tail: proof.summary,
          ms: 0,
          proof,
        });
        continue;
      }
    }
    opts.onCommand?.(cmd);
    const started = Date.now();
    const r = await runShell(cmd, resolvedCwd, timeoutMs);
    results.push({ cmd, ...(strict ? { cwd, source } : {}), exit: r.code, tail: r.tail, ms: Date.now() - started });
  }

  const board = loadTaskBoard(incrementDir, { leaseHours: opts.leaseHours });
  const acs = deriveAcAcceptance(deriveAcStatus(readSpecAcs(incrementDir), board), board);
  const acWarnings = lintSpecAcs(acs);

  // `ok` means "this increment is ready to close": the acceptance criteria in
  // spec.md ARE the definition of done. An AC is met when ticked by hand or
  // when every task covering it is done in the ledger. An AC closed only by
  // accepted skips (skipped-accepted) also lets it close; it is listed by
  // name in verify.md and verify.json and never counted as met. Specs with no AC lines
  // at all stay non-blocking (legacy increments); they are surfaced as a
  // notice by the closure gate instead.
  // An empty command list verifies nothing, so it fails unless a reason is
  // recorded (`specweave verify --reason "<why>"`).
  const reason = opts.reason?.trim() || undefined;
  const commandsOk = results.length > 0 ? results.every((r) => r.exit === 0) : !strict && reason !== undefined;
  if (owners && detected.commands.length === 0 && owners.checks.length === 0) {
    owners.errors.push('Strict verification requires project or owning product checks configured in the project');
  }
  const acCapExceeded = acs.length > MAX_RECOMMENDED_ACS;
  const lintOk = !acWarnings.some(w => w.code === 'deferred-proof-ac');
  const onlyMissingProof = commandsOk && lintOk && !owners?.errors.length && !acCapExceeded &&
    acs.some(a => a.acceptance === 'awaiting-proof') && acs.every(a => acCloses(a) || a.acceptance === 'awaiting-proof');
  const acsOk = lintOk && (acs.length === 0 || acs.every(acCloses)) && !acCapExceeded;

  const report: VerifyReport = {
    ...(onlyMissingProof ? { onlyMissingProof } : {}),
    ok: commandsOk && acsOk && !owners?.errors.length,
    ...(owners ? { strictClose: { errors: owners.errors } } : {}),
    ...(acWarnings.length ? { acWarnings } : {}),
    ranAt: new Date().toISOString(),
    increment: incrementId,
    commands: results.map(({ cmd, exit, cwd, source, proof }) => ({
      cmd,
      exit,
      ...(strict ? { cwd, source } : proof ? { cwd } : {}),
      ...(proof ? { proof } : {}),
    })),
    acs: {
      total: acs.length,
      done: acs.filter((a) => a.done).length,
      skippedAccepted: acs.filter((a) => a.acceptance === 'skipped-accepted').length,
      mixed: acs.filter((a) => a.acceptance === 'mixed').length,
      items: acs.map((a) => ({ id: a.id, done: a.done, via: a.via ?? 'none', tasks: a.tasks ?? [], acceptance: a.acceptance, waivers: a.waivers, ...(a.uncovered ? { uncovered: true } : {}) })),
    },
    tasks: { total: board.counts.total, done: board.counts.done, skipped: board.counts.skipped, open: board.counts.total - board.counts.done - board.counts.skipped },
    skipped: board.tasks
      .filter((t) => t.state.status === 'skipped')
      .map((t) => ({ id: t.id, by: t.state.by, reason: t.state.note })),
    acceptedSkips: board.fold.acceptedSkips,
    ledgerMalformed: board.fold.malformed,
    ...(reason ? { reason } : {}),
  };

  const reportsDir = path.join(incrementDir, 'reports');
  fs.mkdirSync(reportsDir, { recursive: true });
  const mdPath = path.join(reportsDir, 'verify.md');
  const jsonPath = path.join(reportsDir, 'verify.json');
  fs.writeFileSync(mdPath, renderVerifyMd(report, results, acs, board, detected.source), 'utf-8');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + '\n', 'utf-8');

  return { report, results, acs, board, source: detected.source, mdPath, jsonPath };
}

export function renderVerifyMd(report: VerifyReport, results: VerifyCommandResult[], acs: Array<AcEntry & { acceptance?: AcAcceptance; uncovered?: true }>, board: TaskBoard, source: string): string {
  const L: string[] = [];
  L.push(`# Verify — ${report.increment}`);
  L.push('');
  L.push(`${report.ok ? 'PASS' : 'FAIL'} · ${report.ranAt} · commands from ${source}`);
  L.push('');
  L.push('## Commands');
  L.push('');
  if (results.length === 0) {
    L.push(`_${NO_COMMANDS_MESSAGE}. Set \`testing.commands\` in .specweave/config.json._`);
    if (report.reason) L.push('', `Accepted without commands — reason: ${report.reason}`);
  }
  for (const error of report.strictClose?.errors ?? []) L.push(`- FAIL: ${error}`);
  for (const r of results) {
    if (r.cwd) L.push(`- Working directory: ${r.cwd} (${r.source})`);
    L.push(`### \`${r.cmd}\` → exit ${r.exit} (${Math.round(r.ms / 1000)}s)`);
    L.push('');
    L.push('```');
    L.push(r.tail || '(no output)');
    L.push('```');
    L.push('');
  }
  L.push('## Acceptance criteria');
  L.push('');
  const accepted = report.acs.skippedAccepted ?? 0;
  L.push(`${report.acs.done}/${report.acs.total} met${accepted ? ` · ${accepted} skipped (accepted), not verified` : ''}`);
  L.push('');
  if (acs.length) {
    L.push('| AC | Met | Acceptance | Text |');
    L.push('|---|---|---|---|');
    for (const a of acs) L.push(`| ${a.id} | ${a.done ? (a.proof ? 'x (live proof)' : a.via === 'ledger' ? 'x (tasks)' : 'x') : ' '} | ${a.acceptance ?? (a.done ? 'met' : 'open')} | ${a.text.replace(/\|/g, '\\|')} |`);
    L.push('');
  }
  const lintErrors = report.acWarnings?.filter(w => w.code === 'deferred-proof-ac');
  if (lintErrors?.length) {
    L.push('### AC errors (blocking)', '');
    for (const w of lintErrors) L.push(`- ${w.code}: ${w.message}`);
    L.push('');
  }
  const guidance = report.acWarnings?.filter(w => w.code !== 'deferred-proof-ac');
  if (guidance?.length) {
    L.push('### AC guidance warnings (non-blocking)');
    L.push('');
    for (const w of guidance) L.push(`- ${w.message}`);
    L.push('');
  }
  if (report.acceptedSkips?.length) {
    L.push('### Accepted skips (not verified)');
    L.push('');
    const flat = (v: string) => v.replace(/\s+/g, ' ').trim();
    for (const s of report.acceptedSkips) {
      L.push(`- ${s.ac} check \`${flat(s.check)}\` — ${flat(s.reason)}. Accepted by ${flat(s.acceptedBy)} at ${s.acceptedAt}; authorization: ${flat(s.authorization)} (recorded by ${s.by} at ${s.at})`);
    }
    L.push('');
    for (const a of acs.filter((x) => x.uncovered)) {
      L.push(`_${a.id} has no task citing it, so its accepted skips alone closed it. Check that no task cites ${a.id} in a form the parser does not read._`);
    }
    if (acs.some((x) => x.uncovered)) L.push('');
  }
  L.push('## Tasks (ledger)');
  L.push('');
  L.push(renderBoardTable(board));
  L.push('');
  if (report.skipped.length) {
    L.push('### Skipped');
    L.push('');
    for (const s of report.skipped) L.push(`- ${s.id} — ${s.reason ?? '(no reason recorded)'} (${s.by ?? 'unknown'})`);
    L.push('');
  }
  if (report.ledgerMalformed) {
    L.push(`_${report.ledgerMalformed} malformed ledger line(s) skipped — inspect ledger.jsonl._`);
    L.push('');
  }
  return L.join('\n');
}

/** Read reports/verify.json if present. */
export function readVerifyReport(incrementDir: string): VerifyReport | undefined {
  const p = path.join(incrementDir, 'reports', 'verify.json');
  if (!fs.existsSync(p)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as VerifyReport;
  } catch {
    return undefined;
  }
}
