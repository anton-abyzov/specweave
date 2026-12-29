import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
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
  createOwnerProofResolver,
  evaluateGithubChecks,
  isWorkingTreeCleanForCiProof,
  parseGithubOwnerRepo,
  readCiRequiredChecks,
  verifyChecksReceipt,
} from '../../../../src/core/tasks/ci-proof.js';
import { withIncrementLock, withIncrementLockAsync } from '../../../../src/core/tasks/increment-lock.js';
import { lintSpecAcs } from '../../../../src/core/tasks/spec-ac-lint.js';
import { runVerify } from '../../../../src/core/tasks/verify-runner.js';
import { checkClosureGate } from '../../../../src/core/tasks/closure-gate.js';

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

  it('links a required success in configured order, independent of GitHub response order', () => {
    const runs = [
      { name: 'Release watch', status: 'completed', conclusion: 'success', html_url: 'https://example.org/release' },
      { name: 'Unit', status: 'completed', conclusion: 'skipped', html_url: 'https://example.org/skipped' },
      { name: 'Unit', status: 'completed', conclusion: 'neutral', html_url: 'https://example.org/neutral' },
      { name: ' Unit ', status: 'completed', conclusion: 'success', html_url: 'https://example.org/unit' },
    ];
    const status = { statuses: [{ context: 'BUILD', state: 'success', target_url: 'https://example.org/build' }] };
    const proof = evaluateGithubChecks('o/r', 'abc', runs, status, [], ['unit', 'build']);
    expect(proof?.url).toBe('https://example.org/unit');
    expect(proof?.summary).toContain('https://example.org/unit');
    expect(proof?.checksPassed).toBe(3);
    expect(evaluateGithubChecks('o/r', 'abc', runs, status, [], [' build ', 'unit'])?.url)
      .toBe('https://example.org/build');
    expect(evaluateGithubChecks('o/r', 'abc', runs, status, [], ['unit', 'absent'])).toBeUndefined();
    expect(evaluateGithubChecks('o/r', 'abc', runs, { statuses: [{ state: 'pending' }] }, [], ['unit']))
      .toBeUndefined();
  });

  it('uses another required link or the commit checks when the first required success has no URL', () => {
    const runs = [
      { name: 'Release', status: 'completed', conclusion: 'success', html_url: 'https://example.org/release' },
      { name: 'Unit', status: 'completed', conclusion: 'success' },
    ];
    const status = { statuses: [{ context: 'test', state: 'success', target_url: 'https://example.org/test' }] };
    expect(evaluateGithubChecks('o/r', 'abc', runs, status, [], ['unit'])?.url)
      .toBe('https://github.com/o/r/commit/abc/checks');
    expect(evaluateGithubChecks('o/r', 'abc', runs, status, [], ['unit', 'test'])?.url)
      .toBe('https://example.org/test');
    const retry = { name: 'Unit', status: 'completed', conclusion: 'success', html_url: 'https://example.org/retry' };
    expect(evaluateGithubChecks('o/r', 'abc', [...runs, retry], status, [], ['unit'])?.url)
      .toBe('https://example.org/retry');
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
      const demoDir = path.join(root, 'repositories', 'demo');
      fs.mkdirSync(demoDir, { recursive: true });
      execFileSync('git', ['init'], { cwd: demoDir, stdio: 'ignore' });
      execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: demoDir, stdio: 'ignore' });
      execFileSync('git', ['config', 'user.name', 'Test'], { cwd: demoDir, stdio: 'ignore' });
      fs.writeFileSync(path.join(demoDir, 'index.ts'), 'export const v = 1;\n', 'utf8');
      execFileSync('git', ['add', 'index.ts'], { cwd: demoDir, stdio: 'ignore' });
      execFileSync('git', ['commit', '-m', 'init'], { cwd: demoDir, stdio: 'ignore' });
      const demoSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: demoDir, encoding: 'utf8' }).trim();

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
          sha: demoSha,
          url: 'https://github.com/o/r/runs/1',
          summary: `GitHub CI green on ${demoSha.slice(0, 12)} (2 checks)`,
          checksPassed: 2,
        }),
      });
      expect(proven.report.strictClose?.errors).toEqual([]);
      expect(proven.report.acs.done).toBe(2);
      expect(proven.report.ok).toBe(true);
      expect(proven.report.commands).toHaveLength(1);
      expect(proven.report.commands[0].proof?.kind).toBe('ci-proof');
      // Proof-backed owner check preserves literal `source` so strict closure gate passes.
      expect(proven.report.commands[0].source).toBe('config testing.ownerCommands');
      expect(proven.report.acWarnings?.some((w) => w.code === 'process-ceremony-ac' && w.acId === 'AC-02')).toBe(true);

      // End-to-end strict closure gate accepts the proof-backed verify.json on matching clean HEAD.
      fs.writeFileSync(
        path.join(incDir, 'reports', 'review-codex.md'),
        [
          `<!-- specweave review: reviewer=codex model=gpt-6.2-sol family=openai at=${new Date(Date.now() + 1000).toISOString()} -->`,
          '',
          'Verdict: ship',
        ].join('\n'),
        'utf8',
      );
      const gate = checkClosureGate(incDir, incId);
      expect(gate.errors).toEqual([]);
      expect(gate.ok).toBe(true);

      // Uncommitted change in owning checkout invalidates proof at closure time.
      fs.writeFileSync(path.join(demoDir, 'index.ts'), 'export const v = 2;\n', 'utf8');
      const dirtyGate = checkClosureGate(incDir, incId);
      expect(dirtyGate.ok).toBe(false);
      expect(dirtyGate.errors.some((e) => e.includes('uncommitted changes'))).toBe(true);

      // Committing a new HEAD after verify also invalidates the earlier proof at closure time.
      execFileSync('git', ['add', 'index.ts'], { cwd: demoDir, stdio: 'ignore' });
      execFileSync('git', ['commit', '-m', 'post-verify change'], { cwd: demoDir, stdio: 'ignore' });
      const staleHeadGate = checkClosureGate(incDir, incId);
      expect(staleHeadGate.ok).toBe(false);
      expect(staleHeadGate.errors.some((e) => e.includes('current HEAD is'))).toBe(true);

      const forcedLocal = await runVerify(root, incId, incDir, {
        ciProof: false,
        resolveOwnerProof: () => ({
          kind: 'ci-proof',
          sha: demoSha,
          url: 'https://github.com/o/r/runs/1',
          summary: `GitHub CI green on ${demoSha.slice(0, 12)} (2 checks)`,
        }),
      });
      expect(forcedLocal.report.ok).toBe(false);
      expect(forcedLocal.report.commands[0].proof).toBeUndefined();
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('rejects contradictory, outcome-less, wrong-cwd, and argv-mismatched receipts while keeping independent commands isolated', () => {
    const receiptPath = path.join(tmpDir, 'receipt-r2.json');
    const headSha = 'abcdef1234567890abcdef1234567890abcdef12';

    // `all: true` contradicted by a failed command in `commands[]` is rejected.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: true,
        all: true,
        cwd: tmpDir,
        commands: [{ command: 'pnpm test', ok: false, exitCode: 1 }],
      }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm lint')).toBeUndefined();

    // Top-level `cmd` contradicted by a failed entry in `commands[]` is rejected.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: true,
        cmd: 'pnpm test',
        cwd: tmpDir,
        commands: [{ command: 'pnpm test', ok: false, exitCode: 1 }],
      }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();

    // Object entry in `commands[]` with NO outcome fields is rejected.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: true,
        cwd: tmpDir,
        commands: [{ command: 'pnpm test' }],
      }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();

    // Subdirectory `runCwd` mismatch is rejected for repo root.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: true,
        cwd: tmpDir,
        commands: [{ command: 'pnpm test', argv: ['pnpm', 'test'], runCwd: 'apps/web', ok: true, exitCode: 0 }],
      }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test', undefined, 'apps/web')?.kind).toBe(
      'checks-receipt',
    );

    // Argv boundary mismatch is rejected; exact quoted token match passes.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: true,
        cwd: tmpDir,
        commands: [{ command: 'pnpm test a b', argv: ['pnpm', 'test', 'a b'], runCwd: '.', ok: true, exitCode: 0 }],
      }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test a b')).toBeUndefined();
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test "a b"')?.kind).toBe('checks-receipt');

    // Independent per-command outcomes: passing cmd-a stays valid even when unrelated cmd-b failed.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: false,
        exitCode: 1,
        cwd: tmpDir,
        commands: [
          { command: 'pnpm test', argv: ['pnpm', 'test'], runCwd: '.', ok: true, exitCode: 0 },
          { command: 'pnpm lint', argv: ['pnpm', 'lint'], runCwd: '.', ok: false, exitCode: 1 },
        ],
      }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')?.kind).toBe('checks-receipt');
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm lint')).toBeUndefined();

    // Contradictory top-level `ok: false` with NO unrelated failed command is still rejected.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: false,
        cwd: tmpDir,
        commands: [{ command: 'pnpm test', argv: ['pnpm', 'test'], runCwd: '.', ok: true, exitCode: 0 }],
      }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test')).toBeUndefined();

    // Legacy receipts without `runCwd` must NOT act as a wildcard across subdirectories.
    const webDir = path.join(tmpDir, 'apps', 'web');
    fs.mkdirSync(webDir, { recursive: true });
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: true,
        cwd: tmpDir,
        commands: [{ cmd: 'pnpm test', exit: 0 }],
      }),
      'utf8',
    );
    // Valid for repo root itself, but refused for subdirectory `apps/web`.
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test', undefined, '.', tmpDir)?.kind).toBe(
      'checks-receipt',
    );
    expect(verifyChecksReceipt(receiptPath, webDir, headSha, 'pnpm test', undefined, 'apps/web', tmpDir)).toBeUndefined();

    // Legacy repo-matched receipt without `runCwd` is also refused for subdirectories.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: true,
        repo: 'anton-abyzov/specwithcode',
        cwd: '/tmp/other-clean-copy',
        commands: [{ cmd: 'pnpm test', exit: 0 }],
      }),
      'utf8',
    );
    expect(
      verifyChecksReceipt(receiptPath, webDir, headSha, 'pnpm test', 'anton-abyzov/specwithcode', 'apps/web', tmpDir),
    ).toBeUndefined();

    // Legacy receipt whose `cwd` literally equals the subdirectory passes for that subdir,
    // and is refused for the repo root.
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({
        sha: headSha,
        ok: true,
        cwd: webDir,
        commands: [{ cmd: 'pnpm test', exit: 0 }],
      }),
      'utf8',
    );
    expect(verifyChecksReceipt(receiptPath, webDir, headSha, 'pnpm test', undefined, 'apps/web', tmpDir)?.kind).toBe(
      'checks-receipt',
    );
    expect(verifyChecksReceipt(receiptPath, tmpDir, headSha, 'pnpm test', undefined, '.', tmpDir)).toBeUndefined();
  });

  it('never steals a live PID lifecycle lock by age and serializes async callers', async () => {
    const lockPath = path.join(tmpDir, '.lifecycle.lock');
    // Lock owned by THIS live PID with an old mtime must NOT be stolen.
    fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, token: 'live-owner' }), 'utf8');
    const oldTime = new Date(Date.now() - 60_000);
    fs.utimesSync(lockPath, oldTime, oldTime);

    expect(() =>
      withIncrementLock(tmpDir, () => 'stolen', { timeoutMs: 80, staleMs: 10 }),
    ).toThrow(/Timed out waiting for increment lifecycle lock/);
    expect(fs.readFileSync(lockPath, 'utf8')).toContain('live-owner');
    fs.unlinkSync(lockPath);

    // withIncrementLockAsync serializes concurrent async callers in-process.
    const events: string[] = [];
    await Promise.all([
      withIncrementLockAsync(tmpDir, async () => {
        events.push('a-start');
        await new Promise((resolve) => setTimeout(resolve, 40));
        events.push('a-end');
      }),
      withIncrementLockAsync(tmpDir, async () => {
        events.push('b-start');
        await new Promise((resolve) => setTimeout(resolve, 10));
        events.push('b-end');
      }),
    ]);
    expect(events).toEqual(['a-start', 'a-end', 'b-start', 'b-end']);
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  it('re-checks live working tree on every proof lookup including untracked files when showUntrackedFiles=no', () => {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-live-git-'));
    try {
      execFileSync('git', ['init', '-b', 'main'], { cwd: repo, stdio: 'ignore' });
      execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repo, stdio: 'ignore' });
      execFileSync('git', ['config', 'user.name', 'Test'], { cwd: repo, stdio: 'ignore' });
      execFileSync('git', ['config', 'status.showUntrackedFiles', 'no'], { cwd: repo, stdio: 'ignore' });
      fs.writeFileSync(path.join(repo, 'index.ts'), 'export const x = 1;\n', 'utf8');
      execFileSync('git', ['add', 'index.ts'], { cwd: repo, stdio: 'ignore' });
      execFileSync('git', ['commit', '-m', 'init'], { cwd: repo, stdio: 'ignore' });
      const headSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();

      const receiptPath = path.join(repo, '.specweave', 'checks-receipt.json');
      fs.mkdirSync(path.dirname(receiptPath), { recursive: true });
      fs.writeFileSync(
        receiptPath,
        JSON.stringify({
          sha: headSha,
          ok: true,
          cwd: repo,
          commands: [{ command: 'pnpm test', argv: ['pnpm', 'test'], runCwd: '.', ok: true, exitCode: 0 }],
        }),
        'utf8',
      );

      const resolver = createOwnerProofResolver();
      // First lookup: clean tree (only .specweave/ untracked) -> receipt accepted.
      expect(
        resolver({
          projectRoot: repo,
          incrementDir: path.join(repo, '.specweave', 'increments', '0001-test'),
          repoDir: repo,
          cmd: 'pnpm test',
          checksReceiptPath: receiptPath,
        })?.kind,
      ).toBe('checks-receipt');

      // Mutate working tree with an untracked product file after first lookup.
      // Even with `status.showUntrackedFiles=no`, `--untracked-files=all` + live re-check must invalidate proof!
      fs.writeFileSync(path.join(repo, 'generated.ts'), 'export const dirty = true;\n', 'utf8');
      expect(
        resolver({
          projectRoot: repo,
          incrementDir: path.join(repo, '.specweave', 'increments', '0001-test'),
          repoDir: repo,
          cmd: 'pnpm test',
          checksReceiptPath: receiptPath,
        }),
      ).toBeUndefined();
    } finally {
      fs.rmSync(repo, { recursive: true, force: true });
    }
  });
});

describe('product-only AC lint and closure cap', () => {
  it('stays clean for <= 8 product-outcome ACs', () => {
    const warnings = lintSpecAcs([
      { id: 'AC-01', text: 'Users can filter the board by stalled items' },
      { id: 'AC-02', text: 'Moving an unworked increment back to Planned persists to metadata' },
    ]);
    expect(warnings).toEqual([]);
  });

  it('warns on > 8 ACs and on delivery ceremony ACs, and blocks verify and closure gate at > 8 ACs', async () => {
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

    const { root, incDir, incId } = makeWorkspace();
    try {
      const acLines = Array.from({ length: 9 }, (_, i) => `- [x] AC-0${i + 1}: Outcome ${i + 1}`);
      fs.writeFileSync(
        path.join(incDir, 'spec.md'),
        ['# 0042 Too many ACs', '', '## Acceptance Criteria', ...acLines, '', '## Tasks', '', '### T-01 Work', '- AC: AC-01 | Files: a.ts | Test: true', ''].join('\n'),
        'utf8',
      );
      appendEvent(ledgerPath(incDir), { e: 'claim', t: 'T-01', by: 'test@local', at: '2026-10-01T10:01:00Z' });
      appendEvent(ledgerPath(incDir), { e: 'done', t: 'T-01', by: 'test@local', at: '2026-10-01T10:02:00Z', evidence: 'ok' });

      const verified = await runVerify(root, incId, incDir, { commands: ['true'] });
      expect(verified.report.ok).toBe(false);

      const gate = checkClosureGate(incDir, incId);
      expect(gate.ok).toBe(false);
      expect(gate.errors.some((e) => e.includes('cap: 8'))).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
