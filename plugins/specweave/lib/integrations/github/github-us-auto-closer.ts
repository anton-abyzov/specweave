/**
 * GitHub US Auto-Closer — Closes GitHub issues when all ACs are complete
 *
 * For each affected user story, checks if ALL acceptance criteria are
 * marked complete in spec.md. If so, posts a completion comment and
 * closes the associated GitHub issue.
 *
 * @module github-us-auto-closer
 */

import { readFile } from 'fs/promises';
import type { ACState } from '../../../../../src/core/ac-checkbox-formatter.js';
import { parseACStatesForUS } from '../../../../../src/core/ac-state-parser.js';
import { execFileNoThrow } from '../../../../../src/utils/execFileNoThrow.js';
import { parseIssueLinks } from './github-issue-links.js';

export interface AutoCloseOptions {
  owner: string;
  repo: string;
  token?: string;
}

export interface AutoCloseResult {
  closed: Array<{ usId: string; issueNumber: number }>;
  skipped: Array<{ usId: string; reason: string }>;
  errors: Array<{ usId: string; error: string }>;
}

/**
 * Auto-close GitHub issues for user stories with all ACs complete.
 *
 * For each affected US:
 * 1. Parse AC states from spec.md
 * 2. Skip if not all ACs complete
 * 3. Look up GitHub issue link from metadata.json
 * 4. Check if issue already closed (idempotent)
 * 5. Post completion comment
 * 6. Close issue via `gh issue close`
 *
 * Never throws — all errors captured in result.errors.
 */
export async function autoCloseCompletedUserStories(
  incrementId: string,
  affectedUSIds: string[],
  specPath: string,
  options: AutoCloseOptions,
): Promise<AutoCloseResult> {
  const result: AutoCloseResult = { closed: [], skipped: [], errors: [] };

  if (affectedUSIds.length === 0) {
    return result;
  }

  let content: string;
  try {
    content = await readFile(specPath, 'utf-8');
  } catch (err) {
    result.errors.push({
      usId: affectedUSIds[0],
      error: err instanceof Error ? err.message : String(err),
    });
    return result;
  }

  const issueLinks = await parseIssueLinks(specPath);
  const repoSlug = `${options.owner}/${options.repo}`;
  const env = options.token ? { GH_TOKEN: options.token } : undefined;
  const execOpts = env ? { env } : {};

  for (const usId of affectedUSIds) {
    const acStates = parseACStatesForUS(content, usId);

    // Skip if not all ACs complete
    if (acStates.length === 0 || acStates.some(ac => !ac.completed)) {
      result.skipped.push({ usId, reason: 'incomplete-acs' });
      continue;
    }

    // Skip if no issue link
    const link = issueLinks[usId];
    if (!link) {
      result.skipped.push({ usId, reason: 'no-issue-link' });
      continue;
    }

    const issueNum = String(link.issueNumber);

    // Check if already closed (idempotent)
    const viewResult = await execFileNoThrow(
      'gh',
      ['issue', 'view', issueNum, '--json', 'state', '-R', repoSlug],
      execOpts,
    );

    if (viewResult.success) {
      try {
        const issueState = JSON.parse(viewResult.stdout);
        if (issueState.state === 'CLOSED') {
          result.skipped.push({ usId, reason: 'already-closed' });
          continue;
        }
      } catch {
        // Parse error — proceed with close attempt
      }
    }

    // Post completion comment
    const commentBody = buildCompletionComment(incrementId, usId, acStates);
    await execFileNoThrow(
      'gh',
      ['issue', 'comment', issueNum, '--body', commentBody, '-R', repoSlug],
      execOpts,
    );

    // Close the issue
    const closeResult = await execFileNoThrow(
      'gh',
      ['issue', 'close', issueNum, '-R', repoSlug],
      execOpts,
    );

    if (closeResult.success) {
      // Ensure required labels exist before applying them
      await ensureLabelExists('status:completed', repoSlug, execOpts, {
        color: '6f42c1',
        description: 'Completed work item',
      });

      // Update labels: remove status:active, add status:completed
      await execFileNoThrow(
        'gh',
        ['issue', 'edit', issueNum, '--remove-label', 'status:active', '--add-label', 'status:completed', '-R', repoSlug],
        execOpts,
      );
      result.closed.push({ usId, issueNumber: link.issueNumber });
    } else {
      result.errors.push({
        usId,
        error: closeResult.stderr || 'Unknown error closing issue',
      });
    }
  }

  return result;
}

/**
 * Build a completion comment for a fully-complete user story.
 */
function buildCompletionComment(
  incrementId: string,
  usId: string,
  acStates: ACState[],
): string {
  const total = acStates.length;

  let comment = `**All acceptance criteria completed** — ${usId} (Increment ${incrementId})\n\n`;
  comment += `**Status**: ${total}/${total} ACs complete (100%)\n\n`;

  comment += `**Completed**:\n`;
  for (const ac of acStates) {
    comment += `- [x] **${ac.id}**: ${ac.description}\n`;
  }
  comment += '\n';

  comment += `---\n`;
  comment += `Auto-closed by SpecWeave | ${new Date().toISOString().split('T')[0]}\n`;

  return comment;
}

/**
 * Ensure a label exists in the repo before applying it.
 * Creates the label if missing; logs a warning and continues on permission errors.
 */
async function ensureLabelExists(
  labelName: string,
  repoSlug: string,
  execOpts: { env?: Record<string, string> },
  defaults: { color: string; description: string },
): Promise<void> {
  // Check if label exists
  const checkResult = await execFileNoThrow(
    'gh',
    ['label', 'list', '--repo', repoSlug, '--search', labelName, '--json', 'name', '--jq', '.[].name'],
    execOpts,
  );

  if (checkResult.success) {
    const existing = (checkResult.stdout || '').trim().split('\n').filter(Boolean);
    if (existing.some(name => name === labelName)) {
      return; // Label already exists
    }
  }

  // Create the label
  const createResult = await execFileNoThrow(
    'gh',
    ['label', 'create', labelName, '--repo', repoSlug, '--color', defaults.color, '--description', defaults.description, '--force'],
    execOpts,
  );

  if (!createResult.success) {
    // Permission error or other failure — log warning and continue
    console.warn(`⚠️  Could not create label "${labelName}": ${createResult.stderr || 'unknown error'} (continuing without label)`);
  }
}
