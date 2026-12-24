import { it, expect } from 'vitest';
import { lintSpecAcs } from '../../../../src/core/tasks/spec-ac-lint.js';

it.each(['proof limit', 'until then', 'remains open', 'not demonstrated', 'UNVERIFIED'])('flags %s only without a live tag', text => {
  const ac = { id: 'AC-01', text };
  expect(lintSpecAcs([ac])).toMatchObject([{ code: 'deferred-proof-ac' }]);
  expect(lintSpecAcs([{ ...ac, proof: 'live' }])).toEqual([]);
});
