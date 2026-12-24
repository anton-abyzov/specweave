import { it, expect } from 'vitest';
import { deriveAcStatus } from '../../../../src/core/tasks/verify-runner.js';
import { acCloses, deriveAcAcceptance } from '../../../../src/core/tasks/accepted-skip.js';
import type { TaskBoard } from '../../../../src/core/tasks/task-board.js';

it('requires proof before checkbox, terminal tasks or waivers can close a live AC', () => {
  const board = {
    tasks: [{ id: 'T-01', acs: ['AC-01'], state: { status: 'done' } }],
    fold: { acceptedSkips: [{ ac: 'AC-01', check: 'device' }] },
  } as unknown as TaskBoard;
  const [ac] = deriveAcAcceptance(deriveAcStatus([{ id: 'AC-01', done: true, proof: 'live', text: 'Unlock' }], board), board);
  expect(ac).toMatchObject({ done: false, acceptance: 'awaiting-proof' });
  expect(acCloses(ac)).toBe(false);
});
