/**
 * `specweave renumber` - move an increment to a new number picked by the
 * allocator, or heal duplicate numbers (`--fix-duplicates`, alias `fix-duplicates`).
 *
 *   specweave renumber <id|uuid> [--to NNNN | --auto] [--dry-run] [--commit] [--force]
 *   specweave renumber --fix-duplicates [--local-losers] [--upstream] [--dry-run] [--commit] [--quiet]
 *   specweave renumber --backfill-aliases [--dry-run]
 *
 * Exit codes: 0 healed or nothing to do, 2 deferred (a live writer holds a
 * loser), 3 an upstream loser needs a person (`--upstream` on the default branch).
 *
 * @module cli/commands/renumber
 */
import { resolveEffectiveRoot, resolveHookRoot } from '../../utils/find-project-root.js';
import { resolveIncrementId } from '../../utils/resolve-increment-id.js';
import { backfillAliases, EXIT_DEFERRED, fixDuplicates, RENUMBER_PROBE, renumberIncrement, type RenumberResult } from '../../core/increment/renumber.js';

export interface RenumberCommandOptions {
  to?: string; auto?: boolean; dryRun?: boolean; commit?: boolean; force?: boolean;
  fixDuplicates?: boolean; localLosers?: boolean; upstream?: boolean; quiet?: boolean;
  backfillAliases?: boolean; json?: boolean; probe?: boolean; cwd?: string;
}

function print(result: RenumberResult, quiet?: boolean): void {
  if (result.status === 'deferred') process.stderr.write(`deferred ${result.from}: ${result.reason} (retry later, or --force)\n`);
  else if (result.status === 'would-rename') process.stdout.write(`would renumber ${result.from}${result.winner ? ` (loses to ${result.winner})` : ''}\n`);
  else if (!quiet || result.to) process.stdout.write(`renumbered ${result.from} -> ${result.to}${result.winner ? ` (lost to ${result.winner})` : ''}\n`);
}

export function renumberCommand(id: string | undefined, options: RenumberCommandOptions = {}): number {
  if (options.probe) { process.stdout.write(`${RENUMBER_PROBE}\n`); return 0; }
  const cwd = options.cwd ?? process.cwd();
  // --fix-duplicates runs from post-merge and post-rewrite hooks: heal that repository only.
  const hookRoot = options.fixDuplicates ? resolveHookRoot(cwd) : undefined;
  if (hookRoot === null) return 0;
  const root = hookRoot ?? resolveEffectiveRoot(cwd);
  try {
    if (options.backfillAliases) {
      const added = backfillAliases(root, { dryRun: options.dryRun });
      if (options.json) process.stdout.write(JSON.stringify({ added }, null, 2) + '\n');
      else for (const item of added) process.stdout.write(`${options.dryRun ? 'would add' : 'added'} ${item.previous} to ${item.id} previousIds\n`);
      if (!options.json && added.length === 0 && !options.quiet) process.stdout.write('No aliases to add.\n');
      return 0;
    }
    if (options.fixDuplicates) {
      const fix = fixDuplicates(root, { dryRun: options.dryRun, commit: options.commit, force: options.force, upstream: options.upstream, localLosers: true });
      if (options.json) { process.stdout.write(JSON.stringify(fix, null, 2) + '\n'); return fix.exitCode; }
      for (const result of fix.results) print(result, options.quiet);
      for (const loser of fix.upstreamLosers) {
        process.stderr.write(`upstream loser ${loser.name} (winner ${loser.winner}) is on a remote branch: renumber it on the default branch with --upstream --commit\n`);
      }
      if (!options.quiet && fix.results.length === 0 && fix.upstreamLosers.length === 0) process.stdout.write('No duplicate increment numbers.\n');
      return fix.exitCode;
    }
    if (!id) { process.stderr.write('Pass an increment id, or --fix-duplicates\n'); return 1; }
    const resolved = resolveIncrementId(id, root);
    if (resolved === null) { process.stderr.write(`No increment found matching "${id}"\n`); return 1; }
    if (Array.isArray(resolved)) { process.stderr.write(`Ambiguous id "${id}": ${resolved.join(', ')}. Pass the full NNNN-slug.\n`); return 1; }
    const result = renumberIncrement(root, resolved, { to: options.to, dryRun: options.dryRun, commit: options.commit, force: options.force });
    if (options.json) process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    else print(result, options.quiet);
    return result.status === 'deferred' ? EXIT_DEFERRED : 0;
  } catch (error) {
    process.stderr.write(`specweave renumber: ${(error as Error).message}\n`);
    return 1;
  }
}
