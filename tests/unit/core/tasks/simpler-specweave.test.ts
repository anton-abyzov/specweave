import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  appendEvent,
  hasTaskWorkEvents,
  ledgerPath,
  readLedger,
} from '../../../../src/core/tasks/ledger.js';
import {
  ensureIncrementStarted,
  resolveIncrement,
} from '../../../../src/core/tasks/resolve-increment.js';
import { planIncrement } from '../../../../src/core/increment/status-commands.js';
import {
  evaluateGithubChecks,
  isWorkingTreeCleanForCiProof,
  parseGithubOwnerRepo,
  readCiRequiredChecks,
  verifyChecksReceipt,
} from '../../../../src/core/tasks/ci-proof.js';
import { withIncrementLock } from '../../../../src/core/tasks/increment-lock.js';
import { lintSpecAcs } from '../../../../src/core/tasks/spec-ac-lint.js';
import { runVerify } from '../../../../src/core/tasks/verify-runner.js';

function makeWorkspace(): { root: string; incDir: string; incId: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-simpler-'));
  const incId = '0042-simpler-flow';
  const incDir = path.join(root, '.specweave', 'increments', incId);
  fs.mkdirSync(incDir, { recursive: true });
  fs.writeFileSync(
    path.join(root, '.specweave', 'config.json'),
    JSON.stringify({ testing: { commands: [] } }, null, 2),
    'utf8',
  );
  fs.writeFileSync(
    path.join(incDir, 'spec.md'),
    [
      '# 0042 Simpler flow',
      '',
      '## Problem',
      'Simplify lifecycle.',
      '',
      '## Acceptance Criteria',
      '- [ ] AC-01: First product outcome works',
      '',
      '## Tasks',
      '',
      '### T-01 Implement it',
      '- AC: AC-01 | Files: src/a.ts | Test: true',
      '',
    ].join('\n'),
    'utf8',
  );
  fs.writeFileSync(
    path.join(incDir, 'metadata.json'),
    JSON.stringify(
      {
        id: incId,
        status: 'planned',
        type: 'feature',
        created: '2026-10-01T10:00:00Z',
        lastActivity: '2026-10-01T10:00:00Z',
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  fs.writeFileSync(path.join(incDir, 'ledger.jsonl'), '', 'utf8');
  return { root, incDir, incId };
}

describe('simpler SpecWeave lifecycle', () => {
  let root: string;
  let incDir: string;
  let incId: string;
  let prevCwd: string;

  beforeEach(() => {
    prevCwd = process.cwd();
    ({ root, incDir, incId } = makeWorkspace());
    process.chdir(root);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.chdir(prevCwd);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('auto-promotes planned -> active on ensureIncrementStarted and appends a status ledger event', () => {
    const notice = ensureIncrementStarted(incDir);
    expect(notice).toContain('planned → active');
    const meta = JSON.parse(fs.readFileSync(path.join(incDir, 'metadata.json'), 'utf8'));
    expect(meta.status).toBe('active');
    expect(meta.updated).toBeDefined();
    expect(meta.lastActivity).toBe(meta.updated);

    const { events } = readLedger(ledgerPath(incDir));
    expect(events).toHaveLength(1);
    expect(events[0].e).toBe('status');
    expect(events[0].status).toBe('active');
    expect(hasTaskWorkEvents(incDir)).toBe(false);
  });

  it('allows planIncrement() to demote zero-work active increment back to planned', async () => {
    ensureIncrementStarted(incDir);
    await planIncrement({ incrementId: incId, reason: 'defer to next sprint', projectRoot: root });

    const meta = JSON.parse(fs.readFileSync(path.join(incDir, 'metadata.json'), 'utf8'));
    expect(meta.status).toBe('planned');

    const { events } = readLedger(ledgerPath(incDir));
    const statusEvents = events.filter((ev) => ev.e === 'status');
    expect(statusEvents.map((ev) => ev.status)).toEqual(['active', 'planned']);
    expect(statusEvents[1].note).toContain('defer to next sprint');
  });

  it('refuses planIncrement() once task work events exist in ledger.jsonl', async () => {
    ensureIncrementStarted(incDir);
    appendEvent(ledgerPath(incDir), {
      e: 'claim',
      t: 'T-01',
      by: 'test@local',
      at: '2026-10-01T10:05:00Z',
    });
    expect(hasTaskWorkEvents(incDir)).toBe(true);

    const exitSpy = vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null): never => {
      throw new Error(`process.exit(${code})`);
    });

    await expect(
      planIncrement({ incrementId: incId, projectRoot: root }),
    ).rejects.toThrow('process.exit(1)');
    expect(exitSpy).toHaveBeenCalledWith(1);

    const meta = JSON.parse(fs.readFileSync(path.join(incDir, 'metadata.json'), 'utf8'));
    expect(meta.status).toBe('active');
  });

  it('resolves active increment implicitly while explicit id resolves a planned increment', () => {
    const activeId = '0041-in-flight';
    const activeDir = path.join(root, '.specweave', 'increments', activeId);
    fs.mkdirSync(activeDir, { recursive: true });
    fs.writeFileSync(
      path.join(activeDir, 'metadata.json'),
      JSON.stringify({ id: activeId, status: 'active', type: 'feature' }, null, 2) + '\n',
      'utf8',
    );
    fs.writeFileSync(path.join(activeDir, 'spec.md'), '# 0041\n', 'utf8');

    // Implicit resolution picks the single active increment, not the planned one.
    expect(resolveIncrement(root).id).toBe(activeId);
    // Explicit ID still resolves the planned increment cleanly.
    expect(resolveIncrement(root, incId).id).toBe(incId);
  });
});

describe('CI and checks-receipt proof', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-ciproof-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('parses SSH and HTTPS GitHub remote URLs', () => {
    expect(parseGithubOwnerRepo('git@github.com:anton-abyzov/specwithcode.git')).toBe('anton-abyzov/specwithcode');
    expect(parseGithubOwnerRepo('https://github.com/anton-abyzov/specweave.git')).toBe('anton-abyzov/specweave');
    expect(parseGithubOwnerRepo('https://gitlab.com/a/b.git')).toBeUndefined();
  });

  it('verifies checks-receipt JSON strictly against HEAD SHA, repo/cwd, and command coverage', () => {
    const receiptPath = path.join(tmpDir, 'checks.json');
    const headSha = 'abc1234567890abcdef1234567890abcdef12345';

    // Bare {sha, ok: true} without cwd/repo or all/commands is refused.
    fs.writeFileSync(receiptPath, JSON.stringify({ sha: headSha, ok: true }), 'utf8');
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();

    // Missing all/commands is refused even with matching cwd.
    fs.writeFileSync(receiptPath, JSON.stringify({ sha: headSha, ok: true, cwd: tmpDir }), 'utf8');
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();

    // Explicit `all: true` + matching cwd passes for exact SHA.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: true,
        all: true,
        cwd: tmpDir,
      }),
      'utf8',
    );
    const match = verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test');
    expect(match?.kind).toBe('checks-receipt');
    expect(match?.sha).toBe(headSha);
    expect(verifyChecksReceipt(receiptPath, tmpDir, '0000000000000000000000000000000000000000', 'pnpm test')).toBeUndefined();

    // Verification-copy receipt (different cwd, matching repo + command) passes.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: true,
        cwd: '/tmp/other-verification-copy',
        repo: 'anton-abyzov/specwithcode',
        commands: [{ cmd: 'pnpm test', exit: 0 }],
      }),
      'utf8',
    );
    expect(
      verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test', 'anton-abyzov/specwithcode')?.kind,
    ).toBe('checks-receipt');
    // Unmatched command or different repo is refused.
    expect(
      verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm build', 'anton-abyzov/specwithcode'),
    ).toBeUndefined();
    expect(
      verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test', 'other/repo'),
    ).toBeUndefined();

    // Contradictory outcomes (`ok: true` with non-zero `exit`/`exitCode`) and
    // JSON `null` / array / primitive receipts are refused without throwing.
    fs.writeFileSync(receiptPath, 'null', 'utf8');
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();
    fs.writeFileSync(receiptPath, '[]', 'utf8');
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();

    fs.writeFileSync(
      receiptPath,
      JSON.stringify({ sha: headSha, ok: true, exit: 1, all: true, cwd: tmpDir }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();

    fs.writeFileSync(
      receiptPath,
      JSON.stringify({ sha: headSha, ok: true, exitCode: 2, all: true, cwd: tmpDir }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();

    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: true,
        cwd: tmpDir,
        commands: [{ command: 'pnpm test', ok: true, exitCode: 1 }],
      }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();

    // Matching top-level single command with explicit exitCode: 0 passes.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({ sha: headSha, ok: true, exitCode: 0, cwd: tmpDir, command: 'pnpm test' }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')?.kind).toBe('checks-receipt');
  });

  it('treats .specweave-only edits as clean for CI proof while rejecting dirty product files', () => {
    expect(isWorkingTreeCleanForCiProof('')).toBe(true);
    expect(
      isWorkingTreeCleanForCiProof(
        ' M .specweave/increments/0042-simpler-flow/ledger.jsonl\n?? .specweave/increments/0042-simpler-flow/reports/verify.json\n',
      ),
    ).toBe(true);
    expect(
      isWorkingTreeCleanForCiProof(
        ' M .specweave/increments/0042-simpler-flow/ledger.jsonl\n M src/index.ts\n',
      ),
    ).toBe(false);
    expect(isWorkingTreeCleanForCiProof('?? untracked.ts\n')).toBe(false);
  });

  it('fails closed without requiredChecks, ignores advisory checks, and requires positive check coverage', () => {
    const sha = 'abc1234567890abcdef1234567890abcdef12345';

    // Without declared requiredChecks, even a green check + skipped suite is refused.
    const noCoverageDeclared = evaluateGithubChecks(
      'anton-abyzov/specwithcode',
      sha,
      [
        { name: 'No assistant attribution', status: 'completed', conclusion: 'success' },
        { name: 'PR Gate (server 1/3)', status: 'completed', conclusion: 'skipped' },
      ],
      undefined,
      ['claude-review', 'E2E Live (nightly)'],
      [],
    );
    expect(noCoverageDeclared).toBeUndefined();

    // A skipped required check does NOT satisfy requiredChecks.
    const skippedRequired = evaluateGithubChecks(
      'anton-abyzov/specwithcode',
      sha,
      [
        { name: 'No assistant attribution', status: 'completed', conclusion: 'success' },
        { name: 'Unit Tests', status: 'completed', conclusion: 'skipped' },
      ],
      undefined,
      ['claude-review', 'E2E Live (nightly)'],
      ['Unit Tests'],
    );
    expect(skippedRequired).toBeUndefined();

    // Ignores advisory failures when every required check succeeded.
    const pass = evaluateGithubChecks(
      'anton-abyzov/specwithcode',
      sha,
      [
        { name: 'Unit Tests', status: 'completed', conclusion: 'success', html_url: 'https://github.com/o/r/runs/1' },
        { name: 'claude-review', status: 'completed', conclusion: 'failure' },
        { name: 'E2E Live (nightly)', status: 'in_progress', conclusion: null },
      ],
      undefined,
      ['claude-review', 'E2E Live (nightly)'],
      ['Unit Tests'],
    );
    expect(pass?.kind).toBe('ci-proof');
    expect(pass?.checksPassed).toBe(1);

    // Fails when a configured required check is missing from passing checks.
    const missingRequired = evaluateGithubChecks(
      'anton-abyzov/specwithcode',
      sha,
      [{ name: 'Lint', status: 'completed', conclusion: 'success' }],
      undefined,
      ['claude-review', 'E2E Live (nightly)'],
      ['Unit Tests'],
    );
    expect(missingRequired).toBeUndefined();

    // Passes when every required check succeeded.
    const hasRequired = evaluateGithubChecks(
      'anton-abyzov/specwithcode',
      sha,
      [
        { name: 'Lint', status: 'completed', conclusion: 'success' },
        { name: 'Unit Tests', status: 'completed', conclusion: 'success' },
      ],
      undefined,
      ['claude-review', 'E2E Live (nightly)'],
      ['Unit Tests'],
    );
    expect(hasRequired?.kind).toBe('ci-proof');

    const fail = evaluateGithubChecks(
      'anton-abyzov/specwithcode',
      sha,
      [{ name: 'Unit Tests', status: 'completed', conclusion: 'failure' }],
      undefined,
      ['claude-review', 'E2E Live (nightly)'],
      ['Unit Tests'],
    );
    expect(fail).toBeUndefined();

    // Reads per-repo and per-command required checks from .specweave/config.json.
    fs.mkdirSync(path.join(tmpDir, '.specweave'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, '.specweave', 'config.json'),
      JSON.stringify({
        testing: {
          ciProofChecks: {
            'anton-abyzov/specwithcode': {
              'pnpm typecheck': ['PR Gate (typecheck)'],
              '*': ['PR Gate (typecheck)', 'PR Gate (server 1/3)'],
            },
            '*': ['test'],
          },
        },
      }),
      'utf8',
    );
    expect(
      readCiRequiredChecks(tmpDir, path.join(tmpDir, 'specwithcode'), 'anton-abyzov/specwithcode', 'pnpm typecheck'),
    ).toEqual(['PR Gate (typecheck)']);
    expect(
      readCiRequiredChecks(tmpDir, path.join(tmpDir, 'specwithcode'), 'anton-abyzov/specwithcode', 'pnpm test'),
    ).toEqual(['PR Gate (typecheck)', 'PR Gate (server 1/3)']);
    expect(readCiRequiredChecks(tmpDir, path.join(tmpDir, 'other'), 'anton-abyzov/other', 'npm test')).toEqual(['test']);
  });

  it('reclaims stale lifecycle locks and releases clean locks on exit', () => {
    const lockPath = path.join(tmpDir, '.lifecycle.lock');
    // Write a lock owned by a dead PID (99999999)
    fs.writeFileSync(lockPath, JSON.stringify({ pid: 99999999, token: 'dead' }), 'utf8');
    const result = withIncrementLock(tmpDir, () => {
      expect(fs.existsSync(lockPath)).toBe(true);
      return 'acquired';
    });
    expect(result).toBe('acquired');
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  it('skips heavy owner commands in runVerify when resolveOwnerProof proves HEAD SHA, unless ciProof is false', async () => {
    const { root, incDir, incId } = makeWorkspace();
    try {
      fs.mkdirSync(path.join(root, 'repositories', 'demo', '.git'), { recursive: true });
      fs.writeFileSync(
        path.join(root, '.specweave', 'config.json'),
        JSON.stringify({
          workspace: {
            repos: [{ id: 'demo', path: 'repositories/demo' }],
          },
          testing: {
            strictClose: true,
            commands: [],
            ownerCommands: {
              demo: ['exit 1'],
            },
          },
        }),
        'utf8',
      );
      fs.writeFileSync(
        path.join(incDir, 'spec.md'),
        [
          '# 0042 Simpler flow',
          '',
          '## Acceptance Criteria',
          '- [ ] AC-01: Feature works',
          '- [ ] AC-02: PR merged to main',
          '',
          '## Tasks',
          '',
          '### T-01 Change demo',
          '- AC: AC-01, AC-02 | Files: repositories/demo/index.ts | Test: true',
          '',
        ].join('\n'),
        'utf8',
      );
      appendEvent(ledgerPath(incDir), { e: 'claim', t: 'T-01', by: 'test@local', at: '2026-10-01T10:01:00Z' });
      appendEvent(ledgerPath(incDir), { e: 'done', t: 'T-01', by: 'test@local', at: '2026-10-01T10:02:00Z', evidence: 'vitest pass' });

      const proven = await runVerify(root, incId, incDir, {
        resolveOwnerProof: () => ({
          kind: 'ci-proof',
          sha: 'deadbeef1234deadbeef1234deadbeef1234dead',
          url: 'https://github.com/o/r/runs/1',
          summary: 'GitHub CI green on deadbeef1234 (2 checks)',
          checksPassed: 2,
        }),
      });
      expect(proven.report.strictClose?.errors).toEqual([]);
      expect(proven.report.acs.done).toBe(2);
      expect(proven.report.ok).toBe(true);
      expect(proven.report.commands).toHaveLength(1);
      expect(proven.report.commands[0].proof?.kind).toBe('ci-proof');
      expect(proven.report.acWarnings?.some((w) => w.code === 'process-ceremony-ac' && w.acId === 'AC-02')).toBe(true);

      const forcedLocal = await runVerify(root, incId, incDir, {
        ciProof: false,
        resolveOwnerProof: () => ({
          kind: 'ci-proof',
          sha: 'deadbeef1234deadbeef1234deadbeef1234dead',
          url: 'https://github.com/o/r/runs/1',
          summary: 'GitHub CI green on deadbeef1234 (2 checks)',
        }),
      });
      expect(forcedLocal.report.ok).toBe(false);
      expect(forcedLocal.report.commands[0].proof).toBeUndefined();
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('product-only AC lint', () => {
  it('stays clean for <= 8 product-outcome ACs', () => {
    const warnings = lintSpecAcs([
      { id: 'AC-01', text: 'Users can filter the board by stalled items' },
      { id: 'AC-02', text: 'Moving an unworked increment back to Planned persists to metadata' },
    ]);
    expect(warnings).toEqual([]);
  });

  it('warns on > 8 ACs and on delivery ceremony ACs', () => {
    const acs = Array.from({ length: 9 }, (_, i) => ({
      id: `AC-0${i + 1}`,
      text: i === 0
        ? 'PR merged and released to production with screenshots attached'
        : i === 1
          ? 'Owner sign-off received in thread'
          : `Product behavior ${i + 1} works`,
    }));
    const warnings = lintSpecAcs(acs);
    expect(warnings.some((w) => w.code === 'too-many-acs')).toBe(true);
    expect(warnings.some((w) => w.code === 'process-ceremony-ac' && w.acId === 'AC-01')).toBe(true);
    expect(warnings.some((w) => w.code === 'process-ceremony-ac' && w.acId === 'AC-02')).toBe(true);
  });
});
