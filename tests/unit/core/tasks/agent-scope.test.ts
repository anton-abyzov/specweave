/**
 * Per-thread claim names: `SPECWEAVE_AGENT_SCOPE` makes the name
 * `<tool>@<host>#<scope>`. The fold is unchanged, so a hold written under the
 * machine's unscoped name (a "legacy" hold) is released by writing the release
 * under that exact name, which every SpecWeave version folds the same way.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { foldLedger, getAgentId, holdRelation, ledgerPath, readLedger, type LedgerEvent } from '../../../../src/core/tasks/ledger.js';
import { taskCommand, EXIT_LOST_RACE } from '../../../../src/cli/commands/task.js';
import { buildPickup } from '../../../../src/core/session/pickup.js';

const SPEC = `# Demo

## Acceptance Criteria

- [ ] AC-01: One
- [ ] AC-02: Two

## Tasks

### T-01 One
- AC: AC-01 | Files: src/one.ts | Test: true

### T-02 Two
- AC: AC-02 | Files: src/two.ts | Test: true
`;

const BASE = 'claude@mac';
const ME = 'claude@mac#aaaa11112222';
const SIBLING = 'claude@mac#bbbb33334444';

const tmp: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  while (tmp.length) fs.rmSync(tmp.pop()!, { recursive: true, force: true });
});

function mkProject(): { root: string; ledger: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-scope-'));
  tmp.push(root);
  const inc = path.join(root, '.specweave', 'increments', '0001-demo');
  fs.mkdirSync(inc, { recursive: true });
  fs.writeFileSync(path.join(root, '.specweave', 'config.json'), JSON.stringify({ version: '2.0', project: { name: 'demo' } }));
  fs.writeFileSync(path.join(inc, 'metadata.json'), JSON.stringify({ id: '0001-demo', status: 'active', type: 'feature', created: new Date().toISOString() }));
  fs.writeFileSync(path.join(inc, 'spec.md'), SPEC);
  return { root, ledger: ledgerPath(inc) };
}

function capture(): { out: () => string; err: () => string } {
  const o: string[] = [];
  const e: string[] = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((c: any) => { o.push(String(c)); return true; });
  vi.spyOn(process.stderr, 'write').mockImplementation((c: any) => { e.push(String(c)); return true; });
  return { out: () => o.join(''), err: () => e.join('') };
}

const stateOf = (ledger: string, t: string) => foldLedger(readLedger(ledger).events).tasks.get(t);

describe('claim names', () => {
  it('adds a sanitized, capped scope; an explicit SPECWEAVE_AGENT wins unchanged', () => {
    const env = { SPECWEAVE_TOOL: 'claude', SPECWEAVE_HOST: 'mac' };
    expect(getAgentId(env)).toBe(BASE);
    expect(getAgentId({ ...env, SPECWEAVE_AGENT_SCOPE: ' ab/c d#1 ' })).toBe('claude@mac#abcd1');
    expect(getAgentId({ ...env, SPECWEAVE_AGENT_SCOPE: 'x'.repeat(80) })).toBe(`claude@mac#${'x'.repeat(64)}`);
    expect(getAgentId({ ...env, SPECWEAVE_AGENT_SCOPE: '///' })).toBe(BASE);
    expect(getAgentId({ ...env, SPECWEAVE_AGENT: 'api', SPECWEAVE_AGENT_SCOPE: 'abc' })).toBe('api');
    expect(getAgentId({ ...env, SPECWEAVE_AGENT_SCOPE: 'abc' }).split('@')[0]).toBe('claude');
  });

  it('relates holds: self, legacy only for my own unscoped name, else other', () => {
    expect(holdRelation(ME, ME)).toBe('self');
    expect(holdRelation(BASE, ME)).toBe('legacy');
    expect(holdRelation(SIBLING, ME)).toBe('other');
    expect(holdRelation('codex@mac', ME)).toBe('other');
    expect(holdRelation(ME, BASE)).toBe('other');
    expect(holdRelation(undefined, ME)).toBe('other');
  });

  it('the fold keeps two scoped agents apart and opens a legacy hold only for a release under its own name', () => {
    const at = (s: number) => new Date(Date.now() - 60_000 + s * 1000).toISOString();
    const events: LedgerEvent[] = [
      { t: 'T-01', e: 'claim', by: ME, at: at(1) },
      { t: 'T-01', e: 'claim', by: SIBLING, at: at(2) },
      { t: 'T-02', e: 'claim', by: BASE, at: at(1) },
      { t: 'T-02', e: 'release', by: ME, at: at(2) },
    ];
    let fold = foldLedger(events);
    expect(fold.tasks.get('T-01')).toMatchObject({ status: 'claimed', by: ME });
    expect(fold.tasks.get('T-02')).toMatchObject({ status: 'claimed', by: BASE });
    fold = foldLedger([...events, { t: 'T-02', e: 'release', by: BASE, at: at(3) }]);
    expect(fold.tasks.get('T-02')?.status).toBe('open');
  });
});

describe('task CLI with a scoped agent', () => {
  it('refuses a live legacy hold with the release hint, releases it under the holder name, then claims', async () => {
    const { root, ledger } = mkProject();
    capture();
    expect(await taskCommand('claim', 'T-01', undefined, { cwd: root, agent: BASE, commit: false })).toBe(0);
    vi.restoreAllMocks();

    let io = capture();
    expect(await taskCommand('claim', 'T-01', undefined, { cwd: root, agent: ME, commit: false })).toBe(EXIT_LOST_RACE);
    expect(io.err()).toContain(`held by ${BASE}`);
    expect(io.err()).toContain('specweave task release T-01');
    vi.restoreAllMocks();

    io = capture();
    expect(await taskCommand('release', 'T-01', undefined, { cwd: root, agent: ME, commit: false })).toBe(0);
    expect(io.out()).toContain('Released T-01');
    const last = readLedger(ledger).events.at(-1)!;
    expect(last).toMatchObject({ e: 'release', by: BASE, note: `released by ${ME}` });
    expect(stateOf(ledger, 'T-01')?.status).toBe('open');
    expect(await taskCommand('claim', 'T-01', undefined, { cwd: root, agent: ME, commit: false })).toBe(0);
  });

  it('a forced release of another agent\'s hold says NOT released and writes nothing', async () => {
    const { root, ledger } = mkProject();
    capture();
    await taskCommand('claim', 'T-01', undefined, { cwd: root, agent: SIBLING, commit: false });
    vi.restoreAllMocks();
    const before = readLedger(ledger).events.length;
    const io = capture();
    expect(await taskCommand('release', 'T-01', undefined, { cwd: root, agent: ME, force: true, commit: false })).toBe(1);
    expect(io.out()).not.toContain('Released');
    expect(io.err()).toContain('T-01 was NOT released');
    expect(io.err()).toContain(`SPECWEAVE_AGENT='${SIBLING}' specweave task release T-01`);
    expect(readLedger(ledger).events.length).toBe(before);
    expect(stateOf(ledger, 'T-01')).toMatchObject({ status: 'claimed', by: SIBLING });

    // A stale hold is claimable, so the advice is to claim, not to wait.
    const old = new Date(Date.now() - 30 * 86_400_000).toISOString();
    fs.appendFileSync(ledger, JSON.stringify({ t: 'T-02', e: 'claim', by: SIBLING, at: old }) + '\n');
    vi.restoreAllMocks();
    const stale = capture();
    expect(await taskCommand('release', 'T-02', undefined, { cwd: root, agent: ME, force: true, commit: false })).toBe(1);
    expect(stale.err()).toContain('claim it directly: specweave task claim T-02');
    expect(stale.err()).not.toContain('wait for the lease');
  });

  it('--all-mine leaves legacy holds alone; pickup names them apart from other holders', async () => {
    const { root, ledger } = mkProject();
    capture();
    await taskCommand('claim', 'T-01', undefined, { cwd: root, agent: BASE, commit: false });
    await taskCommand('claim', 'T-02', undefined, { cwd: root, agent: SIBLING, commit: false });
    expect(await taskCommand('release', undefined, undefined, { cwd: root, agent: ME, allMine: true, commit: false })).toBe(0);
    vi.restoreAllMocks();
    expect(stateOf(ledger, 'T-01')).toMatchObject({ status: 'claimed', by: BASE });

    const text = buildPickup(root, { agent: ME, incrementId: '0001-demo', gitRoot: root }).text;
    expect(text).toMatch(new RegExp(`Held by ${BASE} \\(this machine, no thread part[^\\n]*\\n  T-01 claimed`));
    expect(text).toMatch(new RegExp(`Held by others:\\n  T-02 claimed by ${SIBLING.replace('#', '\\#')}`));
    expect(text).not.toContain(`T-01 claimed by ${BASE}`);
  });
});
