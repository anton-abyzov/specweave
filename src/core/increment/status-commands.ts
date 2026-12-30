/**
 * Status Command Utilities
 *
 * Helper functions for pause/resume/abandon/status commands
 * Used by slash commands and CLI
 * Part of increment 0007: Smart Status Management
 */

import * as fs from 'fs';
import * as nodePath from 'path';
import chalk from 'chalk';
import { MetadataManager } from './metadata-manager.js';
import { IncrementStatus, IncrementType, computeTransitionPath, countsTowardWipLimit, isValidTransition } from '../types/increment-metadata.js';
import { DisciplineChecker, buildWipNote } from './discipline-checker.js';
import { resolveEffectiveRoot } from '../../utils/find-project-root.js';
import { readStrictClose } from '../tasks/strict-close.js';
import { resolveIncrementId } from '../../utils/resolve-increment-id.js';
import { hasTaskWorkEvents } from '../tasks/ledger.js';
import { withIncrementLock, withIncrementLockAsync } from '../tasks/increment-lock.js';

/**
 * Expand a bare 4-digit id (`0001`) to the folder name (`0001-add-login`).
 *
 * The design says the bare id is accepted wherever an increment id is taken
 * (`specweave complete <NNNN>` spells it out); `pause`/`resume`/`abandon` used
 * to hand the short form straight to MetadataManager and die with
 * "Invalid increment ID format". Unknown / ambiguous ids are returned
 * unchanged so the caller still produces its own error.
 */
export function expandIncrementId(incrementId: string, projectRoot?: string): string {
  if (!incrementId) return incrementId;
  try {
    const resolved = resolveIncrementId(incrementId, projectRoot ?? resolveEffectiveRoot());
    return typeof resolved === 'string' ? resolved : incrementId;
  } catch {
    return incrementId;
  }
}

export interface PauseOptions {
  incrementId: string;
  reason?: string;
  force?: boolean;
}

export interface ResumeOptions {
  incrementId: string;
}

export interface PlanOptions {
  incrementId: string;
  reason?: string;
  projectRoot?: string;
}

export interface AbandonOptions {
  incrementId: string;
  reason?: string;
  force?: boolean;
}

export interface StatusOptions {
  verbose?: boolean;
  type?: IncrementType;
}

/**
 * Pause an active increment
 */
export async function pauseIncrement(options: PauseOptions): Promise<void> {
  const { reason, force } = options;
  const rootDir = resolveEffectiveRoot();
  const incrementId = expandIncrementId(options.incrementId, rootDir);
  const incrementDir = nodePath.join(rootDir, '.specweave', 'increments', incrementId);

  console.log(chalk.blue(`\n⏸️  Pausing increment ${incrementId}...\n`));

  let exitCode = 0;
  try {
    const run = () => {
      MetadataManager.assertStatusKnown(incrementId); // before read(): a refused command repairs nothing
      const metadata = MetadataManager.read(incrementId);

      if (metadata.status === IncrementStatus.PAUSED) {
        if (!force) {
          console.log(chalk.yellow(`⚠️  Increment ${incrementId} is already paused`));
          console.log(chalk.gray(`   Previous reason: ${metadata.pausedReason}`));
          console.log(chalk.gray(`   Paused at: ${metadata.pausedAt}`));
          console.log(chalk.gray(`\n   Use --force to update the reason`));
          return;
        }
      } else if (metadata.status !== IncrementStatus.ACTIVE) {
        console.log(chalk.red(`❌ Cannot pause increment ${incrementId}`));
        console.log(chalk.gray(`   Current status: ${metadata.status}`));
        console.log(chalk.gray(`   Only active increments can be paused`));
        if (metadata.status === IncrementStatus.ABANDONED) {
          console.log(chalk.gray(`\n   💡 Resume it first: specweave resume ${incrementId}`));
        }
        exitCode = 1;
        return;
      }

      const pauseReason = reason || 'No reason provided';
      MetadataManager.updateStatus(incrementId, IncrementStatus.PAUSED, pauseReason);

      console.log(chalk.green(`✅ Increment ${incrementId} paused`));
      console.log(chalk.gray(`📝 Reason: ${pauseReason}`));
      console.log(chalk.gray(`⏸️  No longer counts toward active limit`));
      console.log(chalk.gray(`\n💡 Resume with: specweave resume ${incrementId}\n`));
    };
    if (fs.existsSync(incrementDir)) withIncrementLock(incrementDir, run);
    else run();
  } catch (error) {
    console.log(chalk.red(`\n❌ Failed to pause increment: ${error instanceof Error ? error.message : String(error)}\n`));
    exitCode = 1;
  }
  if (exitCode !== 0) process.exit(exitCode);
}

/**
 * Resume a paused or abandoned increment
 */
export async function resumeIncrement(options: ResumeOptions): Promise<void> {
  const rootDir = resolveEffectiveRoot();
  const incrementId = expandIncrementId(options.incrementId, rootDir);
  const incrementDir = nodePath.join(rootDir, '.specweave', 'increments', incrementId);

  console.log(chalk.blue(`\n▶️  Resuming increment ${incrementId}...\n`));

  let exitCode = 0;
  try {
    const run = () => {
      MetadataManager.assertStatusKnown(incrementId); // before read(): a refused command repairs nothing
      const metadata = MetadataManager.read(incrementId);

      if (metadata.status === IncrementStatus.ACTIVE) {
        console.log(chalk.yellow(`⚠️  Increment ${incrementId} is already active`));
        console.log(chalk.gray(`   Nothing to resume\n`));
        return;
      }

      if (metadata.status === IncrementStatus.COMPLETED) {
        console.log(chalk.red(`❌ Cannot resume increment ${incrementId}`));
        console.log(chalk.gray(`   Status: completed`));
        console.log(chalk.gray(`   Completed increments cannot be resumed\n`));
        exitCode = 1;
        return;
      }

      const RESUMABLE = [
        IncrementStatus.PAUSED,
        IncrementStatus.ABANDONED,
        IncrementStatus.PLANNED,
        IncrementStatus.BACKLOG,
      ];
      if (!RESUMABLE.includes(metadata.status)) {
        console.log(chalk.red(`❌ Cannot resume increment ${incrementId}`));
        console.log(chalk.gray(`   Current status: ${metadata.status}`));
        console.log(chalk.gray(`   Resumable statuses: ${RESUMABLE.join(', ')}\n`));
        exitCode = 1;
        return;
      }

      MetadataManager.updateStatus(incrementId, IncrementStatus.ACTIVE);

      console.log(chalk.green(`✅ Increment ${incrementId} resumed`));
      console.log(chalk.gray(`▶️  Now counts as active`));

      if (metadata.status === IncrementStatus.PAUSED) {
        console.log(chalk.gray(`📝 Was paused for: ${metadata.pausedReason}`));
      } else if (metadata.status === IncrementStatus.ABANDONED) {
        console.log(chalk.gray(`📝 Was abandoned for: ${metadata.abandonedReason}`));
      }

      console.log(chalk.gray(`\n💡 Continue work with: specweave task next ${incrementId}  (Claude Code: /sw:do)\n`));
    };
    if (fs.existsSync(incrementDir)) withIncrementLock(incrementDir, run);
    else run();
  } catch (error) {
    console.log(chalk.red(`\n❌ Failed to resume increment: ${error instanceof Error ? error.message : String(error)}\n`));
    exitCode = 1;
  }
  if (exitCode !== 0) process.exit(exitCode);
}

/**
 * Start an increment: `planned`/`backlog`/`paused` → `active`.
 *
 * The 2.0 loop resolves the single ACTIVE increment for `task`, `verify` and
 * `handoff`. `create-increment` creates in `planned` by default; `start`
 * explicitly activates it (also done automatically on first `task claim`).
 * Idempotent.
 */
export async function startIncrement(options: ResumeOptions): Promise<void> {
  const rootDir = resolveEffectiveRoot();
  const incrementId = expandIncrementId(options.incrementId, rootDir);
  const incrementDir = nodePath.join(rootDir, '.specweave', 'increments', incrementId);

  let exitCode = 0;
  try {
    const run = () => {
      MetadataManager.assertStatusKnown(incrementId); // before read(): a refused command repairs nothing
      const metadata = MetadataManager.read(incrementId);

      if (metadata.status === IncrementStatus.ACTIVE) {
        console.log(chalk.gray(`Increment ${incrementId} is already active`));
        return;
      }

      const STARTABLE = [IncrementStatus.PLANNED, IncrementStatus.BACKLOG, IncrementStatus.PAUSED];
      if (!STARTABLE.includes(metadata.status)) {
        console.log(chalk.red(`❌ Cannot start increment ${incrementId}`));
        console.log(chalk.gray(`   Current status: ${metadata.status}`));
        console.log(chalk.gray(`   Startable statuses: ${STARTABLE.join(', ')}`));
        if (metadata.status === IncrementStatus.ABANDONED) {
          console.log(chalk.gray(`\n   💡 Bring it back first: specweave resume ${incrementId}`));
        }
        exitCode = 1;
        return;
      }

      MetadataManager.updateStatus(incrementId, IncrementStatus.ACTIVE);
      console.log(chalk.green(`✅ Increment ${incrementId} started (${metadata.status} → active)`));
      console.log(chalk.gray(`\n💡 Next: specweave task next\n`));
    };
    if (fs.existsSync(incrementDir)) withIncrementLock(incrementDir, run);
    else run();
  } catch (error) {
    console.log(chalk.red(`\n❌ Failed to start increment: ${error instanceof Error ? error.message : String(error)}\n`));
    exitCode = 1;
  }
  if (exitCode !== 0) process.exit(exitCode);
}

/**
 * Demote a not-yet-worked increment (`active`, `paused`, or `backlog`) back to
 * `planned`. Refuses if `ledger.jsonl` already has any task work events
 * (claim/done/release/block/skip/accept-skip); use `specweave pause <id>`
 * instead once work has started.
 */
export async function planIncrement(options: PlanOptions): Promise<void> {
  const rootDir = options.projectRoot ?? resolveEffectiveRoot();
  const incrementId = expandIncrementId(options.incrementId, rootDir);
  const incrementDir = nodePath.join(rootDir, '.specweave', 'increments', incrementId);

  let exitCode = 0;
  try {
    const run = () => {
      // Before read(): read() shows an unknown status as planned, so "already
      // planned" would be a false success, and it may repair other fields.
      MetadataManager.assertStatusKnown(incrementId, rootDir);
      const metadata = MetadataManager.read(incrementId, rootDir);
      if (metadata.status === IncrementStatus.PLANNED) {
        console.log(chalk.yellow(`ℹ️  Increment ${incrementId} is already planned`));
        return;
      }
      if (
        metadata.status !== IncrementStatus.ACTIVE &&
        metadata.status !== IncrementStatus.PAUSED &&
        metadata.status !== IncrementStatus.BACKLOG
      ) {
        console.log(chalk.red(`❌ Cannot move ${incrementId} to planned from status "${metadata.status}"`));
        if (metadata.status === IncrementStatus.COMPLETED) {
          console.log(chalk.gray(`   Use \`specweave reopen ${incrementId} --reason "..." --workspace <path>\` for completed increments.`));
        }
        exitCode = 1;
        return;
      }

      if (hasTaskWorkEvents(incrementDir)) {
        console.log(chalk.red(`❌ Cannot move ${incrementId} back to planned: ledger.jsonl already has task work events`));
        console.log(chalk.gray(`   Use \`specweave pause ${incrementId} --reason "..."\` to park in-flight work.`));
        exitCode = 1;
        return;
      }

      MetadataManager.updateStatus(incrementId, IncrementStatus.PLANNED, options.reason, rootDir);
      console.log(chalk.green(`✅ Increment ${incrementId} moved to planned (${metadata.status} → planned)`));
    };
    if (fs.existsSync(incrementDir)) withIncrementLock(incrementDir, run);
    else run();
  } catch (error) {
    console.log(chalk.red(`\n❌ Failed to move increment to planned: ${error instanceof Error ? error.message : String(error)}\n`));
    exitCode = 1;
  }
  if (exitCode !== 0) process.exit(exitCode);
}

/**
 * Abandon an increment
 */
export async function abandonIncrement(options: AbandonOptions): Promise<void> {
  const { reason, force } = options;
  const incrementId = expandIncrementId(options.incrementId);

  console.log(chalk.blue(`\n🗑️  Abandoning increment ${incrementId}...\n`));

  try {
    MetadataManager.assertStatusKnown(incrementId); // before read(): a refused command repairs nothing
    // Check if increment exists
    const metadata = MetadataManager.read(incrementId);

    // Validate can abandon
    if (metadata.status === IncrementStatus.ABANDONED) {
      if (!force) {
        console.log(chalk.yellow(`⚠️  Increment ${incrementId} is already abandoned`));
        console.log(chalk.gray(`   Previous reason: ${metadata.abandonedReason}`));
        console.log(chalk.gray(`   Abandoned at: ${metadata.abandonedAt}`));
        console.log(chalk.gray(`\n   Use --force to update the reason`));
        return;
      }
    } else if (metadata.status === IncrementStatus.COMPLETED) {
      console.log(chalk.red(`❌ Cannot abandon increment ${incrementId}`));
      console.log(chalk.gray(`   Status: completed`));
      console.log(chalk.gray(`   Completed increments cannot be abandoned\n`));
      process.exit(1);
    }

    // Prompt for reason if not provided
    const abandonReason = reason || 'No reason provided';

    // Confirmation (if not forced)
    if (!force) {
      console.log(chalk.yellow(`⚠️  WARNING: This will permanently abandon the increment`));
      console.log(chalk.gray(`   Reason: ${abandonReason}`));
      console.log(chalk.gray(`\n   Continue? Type 'yes' to confirm, or Ctrl+C to cancel\n`));

      // In a real implementation, would prompt for confirmation
      // For now, proceeding (assuming force or confirmation)
    }

    // Update status under the per-increment lifecycle lock
    const incrementDir = nodePath.join(resolveEffectiveRoot(), '.specweave', 'increments', incrementId);
    if (fs.existsSync(incrementDir)) {
      withIncrementLock(incrementDir, () => {
        MetadataManager.updateStatus(incrementId, IncrementStatus.ABANDONED, abandonReason);
      });
    } else {
      MetadataManager.updateStatus(incrementId, IncrementStatus.ABANDONED, abandonReason);
    }

    // Success message
    console.log(chalk.green(`✅ Increment ${incrementId} abandoned`));
    console.log(chalk.gray(`📝 Reason: ${abandonReason}`));
    console.log(chalk.gray(`🗑️  No longer counts toward active limit`));
    console.log(chalk.gray(`\n💡 Can be resumed later with: specweave resume ${incrementId}\n`));

  } catch (error) {
    console.log(chalk.red(`\n❌ Failed to abandon increment: ${error instanceof Error ? error.message : String(error)}\n`));
    process.exit(1);
  }
}

export interface CompleteOptions {
  incrementId: string;
  silent?: boolean;  // For auto mode - suppress output
  shipPendingProof?: boolean;
  onPending?: () => void;
  skipValidation?: boolean;  // DANGEROUS: Skip quality gates
  /** Close despite a missing/failing reports/verify.json (stored as metadata.closeReason). */
  reason?: string;
  /** Keep closure strictly local: skip external tracker/living-docs post-completion hooks. */
  skipSync?: boolean;
}

/**
 * Complete an active increment
 *
 * This transitions the increment to "completed" status and then runs the
 * post-completion hooks (LifecycleHookDispatcher.onIncrementDone), which only
 * touch an external tracker when the project explicitly configured closure.
 *
 * Quality gates (unless skipValidation=true):
 * - All tasks must be marked complete
 * - All ACs must be checked
 * - External tool drift check (warns if >24h, blocks if >7d)
 *
 * @since v4.0 - Auto mode stop hook integration
 */
export async function completeIncrement(options: CompleteOptions): Promise<boolean> {
  // Intermediate auto-walk transitions (planning → active → ready_for_review)
  // are bookkeeping, not milestones: their notices contradicted the
  // "completed!" line printed seconds later.
  const previouslySilentTransitions = MetadataManager.suppressTransitionNotices;
  MetadataManager.suppressTransitionNotices = true;
  try {
    return await runCompleteIncrement(options);
  } finally {
    MetadataManager.suppressTransitionNotices = previouslySilentTransitions;
  }
}

async function runCompleteIncrement(options: CompleteOptions): Promise<boolean> {
  const { silent = false, skipValidation = false, skipSync = false } = options;
  const incrementId = expandIncrementId(options.incrementId);
  const closeReason = options.reason?.trim() || undefined;
  const effectiveRoot = resolveEffectiveRoot();
  const incrementDir = nodePath.join(effectiveRoot, '.specweave', 'increments', incrementId);

  const log = (msg: string) => !silent && console.log(msg);
  // The terminal already got the failure from log(); stderr carries it only
  // when output is silenced, so auto/silent mode failures stay visible.
  const failNote = (msg: string) => { if (silent) process.stderr.write(`[completeIncrement] ${msg}\n`); };

  log(chalk.blue(`\nCompleting increment ${incrementId}...\n`));

  let transitionedToCompleted = false;
  try {
    const runLockedTransition = async (): Promise<boolean> => {
      MetadataManager.assertStatusKnown(incrementId); // before read(): a refused command repairs nothing
      // Check if increment exists
      const metadata = MetadataManager.read(incrementId);

      // Validate can complete
      if (metadata.status === IncrementStatus.COMPLETED) {
        log(chalk.yellow(`⚠️  Increment ${incrementId} is already completed`));
        return true;  // Not an error - already complete
      }

      const { pendingCriteria, appendProofTasks } = await import('../tasks/live-proof.js');
      const pending = pendingCriteria(incrementDir);
      if (pending.length) {
        const ids = pending.map(a => a.id);
        if (!options.shipPendingProof) {
          console.error('Awaiting live proof: ' + ids.join(', ') + '. Run specweave ac prove or use --ship-pending-proof.');
          return false;
        }
        const shipped = IncrementStatus.SHIPPED_AWAITING_PROOF;
        if (metadata.status !== shipped && !isValidTransition(metadata.status, shipped)) {
          console.error(`Cannot ship ${incrementId} from ${metadata.status}. Start or resume it first.`);
          return false;
        }
        if (!skipValidation || readStrictClose(effectiveRoot)) {
          const { IncrementCompletionValidator } = await import('./completion-validator.js');
          const validation = await IncrementCompletionValidator.validateCompletion(incrementId, { shipPendingProof: true });
          if (!validation.isValid) {
            console.error(validation.errors.join('\n'));
            return false;
          }
        }
        const steps = appendProofTasks(incrementDir, incrementId, pending);
        const updated = metadata.status === shipped ? metadata : MetadataManager.updateStatus(incrementId, shipped);
        updated.pendingProof = { since: metadata.pendingProof?.since ?? new Date().toISOString(), acs: ids };
        MetadataManager.write(incrementId, updated);
        options.onPending?.();
        console.log(incrementId + ' shipped_awaiting_proof\n' + steps);
        return true;
      }

      // Compute transition path to COMPLETED (auto-walk intermediate states)
      const path = computeTransitionPath(metadata.status, IncrementStatus.COMPLETED);

      if (path === null || path.length === 0) {
        log(chalk.red(`❌ Cannot complete increment ${incrementId}`));
        log(chalk.gray(`   Current status: ${metadata.status}`));
        log(chalk.gray(`   No valid transition path to completed`));
        failNote(`Cannot complete ${incrementId}: no valid transition from "${metadata.status}" to "completed"`);
        return false;
      }

      // Strict policy applies even if the legacy skip flag is supplied.
      if (!skipValidation || readStrictClose(effectiveRoot)) {
        // Dynamic import to avoid circular dependency
        const { IncrementCompletionValidator } = await import('./completion-validator.js');
        const validation = await IncrementCompletionValidator.validateCompletion(incrementId, { reason: closeReason });

        if (!validation.isValid) {
          log(chalk.red(`❌ Increment ${incrementId} failed quality gates:\n`));
          validation.errors.forEach((err) => log(chalk.red(`   • ${err}`)));
          if (validation.warnings && validation.warnings.length > 0) {
            log(chalk.yellow(`\n⚠️  Warnings:\n`));
            validation.warnings.forEach((warn) => log(chalk.yellow(`   • ${warn}`)));
          }
          failNote(`${incrementId} failed quality gates: ${validation.errors.join('; ')}`);
          return false;
        }

        // A PASSING verify is a RESULT, not a warning. It used to be printed
        // under the "⚠️  Warnings (non-blocking)" header, so a clean close read
        // as three problems — the loudest of which was the gate that passed.
        if (validation.info && validation.info.length > 0) {
          log(chalk.gray(`\nℹ️  Checks:\n`));
          validation.info.forEach((line) => log(chalk.gray(`   • ${line}`)));
        }

        // Show warnings but continue
        if (validation.warnings && validation.warnings.length > 0) {
          log(chalk.yellow(`\n⚠️  Warnings (non-blocking):\n`));
          validation.warnings.forEach((warn) => log(chalk.yellow(`   • ${warn}`)));
        }
      } else {
        log(chalk.yellow(`⚠️  Validation skipped — reports/verify.json not checked`));
        log(chalk.gray(`   Run: specweave complete ${incrementId} --yes (without --skip-validation) for enforced closure`));
      }

      // Walk intermediate transitions (all states before the final COMPLETED)
      const intermediateSteps = path.slice(0, -1);
      for (const intermediateStatus of intermediateSteps) {
        try {
          MetadataManager.updateStatus(incrementId, intermediateStatus);
          Object.assign(metadata, MetadataManager.read(incrementId));
        } catch (error) {
          const errMsg = error instanceof Error ? error.message : String(error);
          log(chalk.red(`❌ Failed during intermediate transition to ${intermediateStatus}`));
          log(chalk.gray(`   ${errMsg}`));
          failNote(`Failed transition ${incrementId} to "${intermediateStatus}": ${errMsg}`);
          return false;
        }
      }

      // Post-completion work (explicitly configured tracker closure) runs once,
      // in LifecycleHookDispatcher.onIncrementDone(), after status is COMPLETED.
      if (closeReason) {
        try {
          const current = MetadataManager.read(incrementId);
          MetadataManager.write(incrementId, { ...current, closeReason });
        } catch {
          // best-effort: never block closure on the audit field
        }
      }

      MetadataManager.updateStatus(incrementId, IncrementStatus.COMPLETED);
      transitionedToCompleted = true;
      return true;
    };

    const ok = fs.existsSync(incrementDir)
      ? await withIncrementLockAsync(incrementDir, runLockedTransition, { timeoutMs: 30_000 })
      : await runLockedTransition();
    if (!ok || !transitionedToCompleted) {
      return ok;
    }

    // Dispatch post-increment-done hooks (awaited, error-isolated) unless local-only
    let hookSyncErrors: string[] = [];
    let hookSyncSuccess: string[] = [];
    let ghClosed = 0;
    let ghMilestoneClosed = false;
    const ghErrors: string[] = [];

    if (!skipSync) {
      try {
        const { LifecycleHookDispatcher } = await import(
          '../hooks/LifecycleHookDispatcher.js'
        );
        // `specweave complete` is an explicit user-invoked closure — the
        // closure hook runs inline (living docs → external close → retry drain).
        const hookResult = await LifecycleHookDispatcher.onIncrementDone(
          effectiveRoot,
          incrementId,
        );
        hookSyncErrors = hookResult.syncErrors;
        hookSyncSuccess = hookResult.syncSuccess;
      } catch (hookError) {
        const msg = hookError instanceof Error ? hookError.message : String(hookError);
        hookSyncErrors.push(`Hook dispatch failed: ${msg}`);
        process.stderr.write(`[completeIncrement] Post-closure hook error: ${msg}\n`);
      }

      // Direct GitHub issue closure from metadata.
      // Reads issue numbers from metadata.json (populated by the lifecycle hook above)
      // and closes any that are still open. Does NOT re-trigger sync — just closes.
      try {
        // Only when the project asked for it: status changes never touch a
        // tracker unless hooks.post_increment_done says to close issues.
        const done = (JSON.parse(fs.readFileSync(nodePath.join(effectiveRoot, '.specweave', 'config.json'), 'utf8')) as
          { hooks?: { post_increment_done?: { close_github_issue?: boolean; close_external_issue?: boolean } } }).hooks?.post_increment_done;
        if (done?.close_github_issue !== true && done?.close_external_issue !== true) throw new SkipClosure();
        const { GitHubReconciler } = await import('../../sync/github-reconciler.js');
        const closureResult = await GitHubReconciler.closeCompletedIncrementIssues(
          effectiveRoot,
          incrementId,
          log,
        );
        ghClosed = closureResult.closed;
        ghMilestoneClosed = closureResult.milestoneClose;
        ghErrors.push(...closureResult.errors);
      } catch (fallbackError) {
        if (!(fallbackError instanceof SkipClosure) && !isMissingFile(fallbackError)) {
          ghErrors.push(fallbackError instanceof Error ? fallbackError.message : String(fallbackError));
        }
      }
    }

    log(chalk.green(`\n✅ Increment ${incrementId} completed!`));
    log(chalk.gray(`📦 Status changed to: completed`));

    // ── Sync status summary ──────────────────────────────────
    // GitHub issue/milestone closure summary
    if (ghClosed > 0 || ghMilestoneClosed) {
      const parts: string[] = [];
      if (ghClosed > 0) parts.push(`${ghClosed} issue(s) closed`);
      if (ghMilestoneClosed) parts.push('milestone closed');
      log(chalk.green(`   GitHub sync: ${parts.join(', ')}`));
    }
    for (const err of ghErrors) {
      log(chalk.yellow(`   GitHub sync: failed (${err}) — run specweave sync push to retry`));
    }

    // Hook-level sync results (living docs, GitHub project, closure coordinator)
    for (const s of hookSyncSuccess) {
      log(chalk.green(`   Sync: ${s}`));
    }
    for (const e of hookSyncErrors) {
      log(chalk.yellow(`   Sync: ${e} — run specweave sync push to retry`));
    }

    return true;

  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    log(chalk.red(`\n❌ Failed to complete increment: ${msg}\n`));
    failNote(`Unexpected failure for ${incrementId}: ${msg}`);
    return false;
  }
}

/**
 * Show status of all increments
 */
export async function showStatus(options: StatusOptions = {}): Promise<void> {
  const { verbose, type } = options;

  console.log(chalk.blue.bold(`\n📊 Increment Status\n`));

  try {
    // Get all increments
    let allIncrements = MetadataManager.getAll();
    let increments = allIncrements;

    // Filter by type if specified
    if (type) {
      increments = increments.filter(m => m.type === type);
    }

    // Group by status. "Active" is exactly what the advisory WIP note counts
    // (countsTowardWipLimit) so `status` and `check-discipline` never disagree;
    // not-started increments are shown as their own group.
    const planning = increments.filter(
      m => m.status === IncrementStatus.PLANNED || m.status === IncrementStatus.BACKLOG,
    );
    const active = increments.filter(m => countsTowardWipLimit(m.status));
    const paused = increments.filter(m => m.status === IncrementStatus.PAUSED);
    const completed = increments.filter(m => m.status === IncrementStatus.COMPLETED);
    const abandoned = increments.filter(m => m.status === IncrementStatus.ABANDONED);

    // Calculate overall progress
    const totalIncrements = allIncrements.length;
    const completedCount = allIncrements.filter(m => m.status === IncrementStatus.COMPLETED).length;
    const overallProgress = totalIncrements > 0 ? Math.round((completedCount / totalIncrements) * 100) : 0;

    // Show overall progress (prominent)
    console.log(chalk.cyan.bold(`📈 Overall Progress: ${completedCount}/${totalIncrements} increments complete (${overallProgress}%)`));
    console.log('');

    // Show planning increments (not counted as active)
    if (planning.length > 0) {
      console.log(chalk.magenta.bold(`📝 Planned (${planning.length}):`));
      planning.forEach(m => {
        console.log(`  ${chalk.magenta('○')} ${m.id} [${m.type}]`);
      });
      console.log('');
    }

    // Show active increments
    if (active.length > 0) {
      console.log(chalk.cyan.bold(`▶️  Active (${active.length}):`));
      active.forEach(m => {
        const extended = MetadataManager.getExtended(m.id);
        console.log(`  ${chalk.green('●')} ${m.id} [${m.type}]`);
        if (verbose) {
          console.log(chalk.gray(`     Progress: ${extended.progress || 0}%`));
          console.log(chalk.gray(`     Age: ${extended.ageInDays} days`));
        }
      });
      console.log('');
    }

    // Show paused increments (ALWAYS show reason - critical info)
    if (paused.length > 0) {
      console.log(chalk.yellow.bold(`⏸️  Paused (${paused.length}):`));
      paused.forEach(m => {
        const extended = MetadataManager.getExtended(m.id);
        console.log(`  ${chalk.yellow('⏸')} ${m.id} [${m.type}]`);
        console.log(chalk.gray(`     Reason: ${m.pausedReason || 'No reason provided'}`));
        if (verbose) {
          console.log(chalk.gray(`     Paused: ${extended.daysPaused} days ago`));
        }
      });
      console.log('');
    }

    // Advisory WIP note (never blocks)
    const wipNote = buildWipNote(active.length, new DisciplineChecker(resolveEffectiveRoot()).getLimits().activeIncrements);
    if (wipNote) {
      console.log(chalk.blue(`ℹ️  ${wipNote.message}`));
      console.log('');
    }

    // Show summary
    console.log(chalk.gray(`📊 Summary:`));
    console.log(chalk.gray(`   Planned: ${planning.length}`));
    console.log(chalk.gray(`   Active: ${active.length}`));
    console.log(chalk.gray(`   Paused: ${paused.length}`));
    console.log(chalk.gray(`   Completed: ${completed.length}`));
    console.log(chalk.gray(`   Abandoned: ${abandoned.length}`));
    console.log(chalk.gray(`   Total: ${increments.length}\n`));

    // Show next actions
    if (active.length === 0 && planning.length > 0) {
      console.log(chalk.gray(`💡 Start a planned increment: specweave start <id>`));
    } else if (active.length === 0 && paused.length > 0) {
      console.log(chalk.gray(`💡 Resume a paused increment: specweave resume <id>`));
    } else if (active.length === 0) {
      console.log(chalk.gray(`💡 Start new increment: specweave create-increment "<title>"`));
    }

  } catch (error) {
    console.log(chalk.red(`\n❌ Failed to show status: ${error instanceof Error ? error.message : String(error)}\n`));
    process.exit(1);
  }
}

class SkipClosure extends Error {}

function isMissingFile(e: unknown): boolean {
  return (e as NodeJS.ErrnoException)?.code === 'ENOENT';
}
