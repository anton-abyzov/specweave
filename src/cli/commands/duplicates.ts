/**
 * `specweave duplicates [--staged] [--json]` - report increment number collisions.
 *
 * `--staged` is the pre-commit check: it blocks (exit 1) only when this commit
 * adds an increment folder whose collision key already belongs to a different
 * folder in the index, HEAD or a last-fetched remote-tracking ref. Duplicates
 * that sit only in the working tree are printed as a warning and never block
 * an unrelated commit. Without `--staged` it lists working-tree duplicates and
 * exits 1 when there are any. `--probe` prints the protocol tag hooks look for.
 *
 * @module cli/commands/duplicates
 */
import { checkStagedCollisions, workingTreeCollisions } from '../../core/increment/duplicate-detector.js';
import { resolveEffectiveRoot, resolveHookRoot } from '../../utils/find-project-root.js';

export const DUPLICATES_PROBE = 'duplicates-v1';

export interface DuplicatesOptions { staged?: boolean; json?: boolean; probe?: boolean; quiet?: boolean; cwd?: string }

export function duplicatesCommand(options: DuplicatesOptions = {}): number {
  if (options.probe) { process.stdout.write(`${DUPLICATES_PROBE}\n`); return 0; }
  const cwd = options.cwd ?? process.cwd();
  // The staged check runs from a repository's own hook: judge that repository only.
  const hookRoot = options.staged ? resolveHookRoot(cwd) : undefined;
  if (hookRoot === null) return 0;
  const root = hookRoot ?? resolveEffectiveRoot(cwd);
  if (!options.staged) {
    const found = [...workingTreeCollisions(root)].map(([key, folders]) => ({ key, folders }));
    if (options.json) process.stdout.write(JSON.stringify({ duplicates: found }, null, 2) + '\n');
    else if (found.length === 0) { if (!options.quiet) process.stdout.write('No duplicate increment numbers.\n'); }
    else {
      for (const dup of found) process.stdout.write(`Duplicate ${dup.key}: ${dup.folders.join(', ')}\n`);
      process.stdout.write('Fix: specweave renumber --fix-duplicates --local-losers\n');
    }
    return found.length === 0 ? 0 : 1;
  }
  let result;
  try { result = checkStagedCollisions(root); }
  catch (error) {
    process.stderr.write(`specweave duplicates: cannot read Git state: ${(error as Error).message}\n`);
    return 1;
  }
  if (options.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    return result.collisions.length === 0 ? 0 : 1;
  }
  for (const warning of result.warnings) {
    process.stderr.write(`warning: duplicate increment number ${warning.key} in the working tree (${warning.folders.join(', ')}); not part of this commit\n`);
  }
  if (result.warnings.length > 0) process.stderr.write('  heal with: specweave renumber --fix-duplicates --local-losers\n');
  for (const collision of result.collisions) {
    const others = collision.others.map((other) => `${other.name} (${other.where})`).join(', ');
    process.stderr.write(`DUPLICATE INCREMENT NUMBER ${collision.key}: staged ${collision.staged} collides with ${others}\n`);
  }
  if (result.collisions.length > 0) {
    process.stderr.write('  Renumber the new folder: specweave renumber <id> --auto (never pick a number by hand)\n');
    return 1;
  }
  if (!options.quiet && result.warnings.length === 0) process.stdout.write('No staged increment collisions.\n');
  return 0;
}
