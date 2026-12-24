import { it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildPickup } from '../../../../src/core/session/pickup.js';
import { completeIncrement } from '../../../../src/core/increment/status-commands.js';
import { runVerify } from '../../../../src/core/tasks/verify-runner.js';
import { checkClosureGate } from '../../../../src/core/tasks/closure-gate.js';
import { taskCommand } from '../../../../src/cli/commands/task.js';
import { IncrementCompletionValidator } from '../../../../src/core/increment/completion-validator.js';
import { acCommand } from '../../../../src/cli/commands/ac.js';
import { pendingListings } from '../../../../src/core/tasks/live-proof.js';
import { loadTaskBoard, nextTask } from '../../../../src/core/tasks/task-board.js';
import { resolveIncrement } from '../../../../src/core/tasks/resolve-increment.js';

it('ships once, stays discoverable, then closes on proof without repeating passing checks', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-ship-'));
  const id = '0001-live';
  const dir = path.join(root, '.specweave/increments', id);
  const file = (name: string) => path.join(dir, name);
  const metadata = () => JSON.parse(fs.readFileSync(file('metadata.json'), 'utf8'));
  vi.spyOn(process, 'cwd').mockReturnValue(root);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(root, '.specweave/config.json'), '{}');
    const now = new Date().toISOString();
    fs.writeFileSync(file('metadata.json'), JSON.stringify({ id, created: now, lastActivity: now, type: 'feature', status: 'active' }));
    fs.writeFileSync(file('spec.md'), '# Example\n- [x] AC-01 [live]: I can unlock\n');
    const opts = { incrementId: id, skipSync: true, silent: true };
    const original = fs.readFileSync(file('spec.md'), 'utf8');
    const ship = () => completeIncrement({ ...opts, shipPendingProof: true });
    for (const status of ['planned', 'paused', 'backlog']) {
      fs.writeFileSync(file('metadata.json'), JSON.stringify({ ...metadata(), status }));
      expect(await ship()).toBe(false);
      expect(fs.readFileSync(file('spec.md'), 'utf8')).toBe(original);
    }
    fs.writeFileSync(file('metadata.json'), JSON.stringify({ ...metadata(), status: 'active' }));
    await runVerify(root, id, dir, { commands: ['exit 1'] });
    expect(await ship()).toBe(false);
    fs.writeFileSync(file('spec.md'), original + '- [x] AC-02: proof limit\n');
    const lint = await runVerify(root, id, dir, { commands: ['true'] });
    expect(fs.readFileSync(lint.mdPath, 'utf8')).toContain('### AC errors (blocking)');
    expect(checkClosureGate(dir, id).errors.join()).toContain('deferred-proof-ac');
    expect(await ship()).toBe(false);
    fs.writeFileSync(file('spec.md'), original + '## Tasks\n### T-01 Build\n- AC: AC-01\n');
    await runVerify(root, id, dir, { commands: ['true'] });
    expect(await ship()).toBe(false);
    expect(metadata().status).toBe('active');
    fs.writeFileSync(file('spec.md'), original);
    const result = await runVerify(root, id, dir, { commands: ['true'] });
    expect(result.report.ok).toBe(false);
    expect(result.report.acs.items?.[0].acceptance).toBe('awaiting-proof');
    expect(checkClosureGate(dir, id, { reason: 'override' }).ok).toBe(false);
    expect(await completeIncrement({ ...opts, skipValidation: true })).toBe(false);
    for (let i = 0; i < 2; i++) expect(await completeIncrement({ ...opts, shipPendingProof: true })).toBe(true);
    expect(metadata().status).toBe('shipped_awaiting_proof');
    expect(resolveIncrement(root).id).toBe(id);
    expect(pendingListings(root)[0]).toContain('(0d): AC-01');
    expect(buildPickup(root).text).toContain('T-PROOF-AC-01');
    expect(buildPickup(root).text).toContain('specweave ac prove 0001-live AC-01');
    const board = loadTaskBoard(dir);
    expect(board.tasks).toHaveLength(1);
    expect(nextTask(board)?.id).toBe('T-PROOF-AC-01');
    for (const action of ['done', 'skip']) {
      expect(await taskCommand(action, 'T-PROOF-AC-01', id, { cwd: root, evidence: 'test', reason: 'test' })).toBe(2);
    }
    expect(fs.readFileSync(file('ledger.jsonl'), 'utf8')).not.toContain('T-PROOF-AC-01');
    fs.writeFileSync(file('audit.json'), '{"unlocked":true}');
    expect(await acCommand('prove', id, 'AC-01', { cwd: root, observedAt: now, observedBy: 'Pat', devices: 'a,b', words: 'It unlocked', evidence: 'audit.json' })).toBe(0);
    expect(nextTask(loadTaskBoard(dir))).toBeUndefined();
    fs.writeFileSync(file('tasks.md'), '### T-01 Build\n- [x] done\n');
    fs.writeFileSync(file('spec.md'), '- [ ] **AC-01** [live]: I can unlock\n');
    expect(await IncrementCompletionValidator.countOpenACs(id)).toBe(0);
    expect(await completeIncrement(opts)).toBe(true);
    expect(metadata().status).toBe('completed');
    expect(metadata().pendingProof).toBeUndefined();
  } finally {
    vi.restoreAllMocks();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
