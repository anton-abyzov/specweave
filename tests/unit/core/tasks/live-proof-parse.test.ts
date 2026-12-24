import { it, expect } from 'vitest';
import { parseSpecAcs } from '../../../../src/core/tasks/verify-runner.js';

it('preserves the marker when criteria are moved to story groups and renumbered', () => {
  const line = '- [x] AC-01 [live]: I can unlock my Mac';
  const [original] = parseSpecAcs(line);
  expect(original).toEqual({ id: 'AC-01', proof: 'live', done: false, text: 'I can unlock my Mac' });
  const moved = '## US-2\n- AC-02: ordinary\n' + line.replace('AC-01', '**AC-US2-03**');
  expect(parseSpecAcs(moved)[1]).toEqual({ ...original, id: 'AC-US2-03' });
  expect(parseSpecAcs('- AC-04 [live] — observed')[0].text).toBe('observed');
});

it.each(['**AC-US1-01** (P0) [live]', '**AC-01 [live]**'])('recognizes %s', id => {
  expect(parseSpecAcs(`- [x] ${id}: Unlock`)[0]).toMatchObject({ proof: 'live', text: 'Unlock', done: false });
});
