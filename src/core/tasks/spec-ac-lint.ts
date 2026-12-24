/**
 * Product-only Acceptance Criteria linter.
 *
 * Keeps `## Acceptance Criteria` focused on verifiable product outcomes
 * (<= 8 ACs) instead of process ceremony (PR merge, release/publish, deploy,
 * screenshots, owner sign-off), which belongs in the standard closure gate.
 *
 * Non-blocking: returns warnings surfaced in `verify.md`, `verify.json`, and
 * CLI output.
 *
 * @module core/tasks/spec-ac-lint
 */

import type { AcEntry } from './verify-runner.js';

export const MAX_RECOMMENDED_ACS = 8;

const DELIVERY_CEREMONY_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  {
    label: 'PR merge / GitHub PR',
    pattern: /\b(?:pr\s*(?:#\d+\s*)?(?:merged|opened|approved)|pull request\s+(?:merged|opened|approved)|merged to (?:main|develop))\b/i,
  },
  {
    label: 'release / publish',
    pattern: /\b(?:released\s+to|published\s+to\s+npm|npm\s+publish|app\s+release\s+shipped|version\s+bumped\s+and\s+published|request-release\.sh)\b/i,
  },
  {
    label: 'production deploy',
    pattern: /\b(?:deployed\s+to\s+(?:prod|production|staging)|rollout\s+verified\s+in\s+production)\b/i,
  },
  {
    label: 'screenshots / visual sign-off',
    pattern: /\b(?:screenshots?\s+(?:attached|captured|saved|in\s+reports)|owner\s+(?:sign-off|approval|approved\s+in\s+chat))\b/i,
  },
];

export interface AcLintWarning {
  code: 'deferred-proof-ac' | 'too-many-acs' | 'process-ceremony-ac';
  acId?: string;
  message: string;
}

export function lintSpecAcs(acs: ReadonlyArray<Pick<AcEntry, 'id' | 'text' | 'proof'>>): AcLintWarning[] {
  const warnings: AcLintWarning[] = [];
  if (acs.length > MAX_RECOMMENDED_ACS) {
    warnings.push({
      code: 'too-many-acs',
      message: `${acs.length} acceptance criteria exceed the recommended cap of ${MAX_RECOMMENDED_ACS} verifiable product outcomes; trim or split the increment`,
    });
  }
  for (const ac of acs) {
    if (!ac.proof && /\b(proof limit|until then|remains open|not demonstrated|unverified)\b/i.test(ac.text)) {
      warnings.push({ code: 'deferred-proof-ac', acId: ac.id, message: ac.id + ' defers proof. Tag it [live] and record the observation.' });
    }
    const matched = DELIVERY_CEREMONY_PATTERNS.find((rule) => rule.pattern.test(ac.text));
    if (matched) {
      warnings.push({
        code: 'process-ceremony-ac',
        acId: ac.id,
        message: `${ac.id} reads like delivery ceremony (${matched.label}); keep ACs product-only and rely on the standard closure gate`,
      });
    }
  }
  return warnings;
}
