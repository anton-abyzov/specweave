/**
 * Create Increment Command
 *
 * CLI bridge for createIncrementTemplates() - creates template files
 * for new increments that must be completed via PM/Architect skills.
 *
 * Short form (what CLAUDE.md/AGENTS.md document):
 *   specweave create-increment "Add login form"
 * Long form (explicit id / project):
 *   specweave create-increment --id "0042-login" --title "Login" --description "..." --project "my-app"
 *
 * @module create-increment
 */

import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';
import { createIncrementTemplates } from '../../core/increment/template-creator.js';
import { LifecycleHookDispatcher } from '../../core/hooks/LifecycleHookDispatcher.js';
import { readConfig } from '../../core/config/config-manager.js';
import type { DeepInterviewMode } from '../../core/config/types.js';
import { findEffectiveRoot } from '../../utils/find-project-root.js';
import { shortName, SHORT_NAME_MAX_LENGTH, SHORT_NAME_MAX_WORDS } from '../../utils/short-name.js';
import { supersedeIncrement, setParentIncrement } from '../../core/tasks/supersede.js';
import { detectSessionId } from '../../core/tasks/ledger.js';
import { recordIncrementWork } from '../../core/tasks/work-session.js';
import { autoCommitIncrement, describeAutoCommit } from '../../core/increment/auto-commit.js';


export interface CreateIncrementOptions {
  id?: string;
  autoId?: boolean;
  name?: string;
  title: string;
  /** Defaults to the title. */
  description?: string;
  /** Defaults to config `project.name`, else the project folder name. */
  project?: string;
  board?: string;
  type?: string;
  priority?: string;
  json?: boolean;
  projectRoot?: string;
  /**
   * @deprecated Hidden no-op kept so old callers do not fail on an unknown
   * option. Parallel planning was removed; it prints a notice and writes nothing.
   */
  parallel?: boolean;

  /**
   * Increment this one replaces. The old increment moves to `abandoned` with
   * `closeReason: "superseded by <new id>"`, the new one records `supersedes`.
   */
  supersedes?: string;

  /** Parent increment (split-off / follow-up work), recorded as `parent`. */
  parent?: string;

  /**
   * Also scaffold `plan.md`. Off by default: in 2.0 spec.md carries the
   * Approach and plan.md is an optional overflow for large designs.
   */
  withPlan?: boolean;

  /**
   * Create the increment as `planned` (default).
   * `specweave start <id>` — or the first task claim/work event — activates it.
   */
  planned?: boolean;

  /**
   * Create the increment directly as `active` instead of `planned`.
   */
  active?: boolean;

  /** `--no-commit` → false: skip the `git.autoCommitIncrement` commit. */
  commit?: boolean;
}

/** Printed when no `.specweave/config.json` is found for the folder. */
export const NOT_SET_UP_MESSAGE =
  'This folder is not set up for SpecWeave. Run `specweave init` here first. ' +
  "In SpecWithCode, press Set up SpecWeave on the project's Board tab.";

/** Thrown after NOT_SET_UP_MESSAGE is printed; the CLI exits non-zero. */
export class NotSetUpError extends Error {
  readonly code = 'not-set-up';
  constructor() {
    super(NOT_SET_UP_MESSAGE);
    this.name = 'NotSetUpError';
  }
}

function hasConfig(root: string): boolean {
  try {
    return fs.statSync(path.join(root, '.specweave', 'config.json')).isFile();
  } catch {
    return false;
  }
}

export async function createIncrementCommand(options: CreateIncrementOptions): Promise<void> {
  const {
    id,
    title,
    board,
    type,
    priority,
    json = false,
    projectRoot: rawProjectRoot,
    supersedes,
    parent,
    withPlan = false,
    planned,
    active = false,
  } = options;
  const resolvedPlanned = active ? false : (planned ?? true);

  if (id && options.autoId) {
    throw new Error('Cannot use both --id and --auto-id. Use one or the other.');
  }
  if (!title || !title.trim()) {
    throw new Error('A title is required: specweave create-increment "Add login form"');
  }

  // `specweave create-increment "Add login form"` is the short form: no --id means
  // auto-id, and the folder suffix is a short name made from the title: at most
  // 5 words and 40 characters, fillers dropped. A --name is kept, only capped.
  const autoId = id ? false : true;
  const name = options.name !== undefined
    ? shortName(options.name, { from: 'name' })
    : (autoId ? shortName(title) : undefined);
  if (autoId && options.name !== undefined && !name) {
    throw new Error(`--name "${options.name}" has no letters or digits; pass a kebab-case name such as card-answer-provenance.`);
  }
  if (autoId && options.name !== undefined && name && name !== options.name.trim()) {
    console.error(chalk.yellow(`Using --name "${name}": increment names are kebab-case, at most ${SHORT_NAME_MAX_WORDS} words and ${SHORT_NAME_MAX_LENGTH} characters.`));
  }
  if (autoId && !name) {
    throw new Error('Could not derive an increment name from the title; pass --name.');
  }
  const description = options.description ?? title;

  if (options.parallel) {
    console.error(chalk.yellow('--parallel is deprecated and does nothing: parallel planning was removed. Split tasks by disjoint Files to run them as sw-do lanes.'));
  }

  // Resolve effective root: umbrella root in multi-repo, local root in single-repo.
  // A folder that was never set up is refused: writing increments there leaves a
  // half-made .specweave that no SpecWeave tool reads (1396 AC-04).
  const found = rawProjectRoot ? path.resolve(rawProjectRoot) : findEffectiveRoot(process.cwd());
  if (!found || !hasConfig(found)) {
    // The CLI's top-level handler prints the message and exits 1.
    if (json) console.log(JSON.stringify({ success: false, error: NOT_SET_UP_MESSAGE, code: 'not-set-up' }));
    throw new NotSetUpError();
  }
  const projectRoot = found;

  // Resolve increment ID: explicit or placeholder (template-creator handles atomic ID when autoId=true)
  const resolvedId = autoId ? '' : id!;

  let deepInterview: DeepInterviewMode | undefined;
  let configProjectName: string | undefined;
  try {
    const config = await readConfig(projectRoot);
    deepInterview = config?.planning?.deepInterview;
    configProjectName = config?.project?.name;
  } catch (error) {
    // Config reading can fail for missing file (expected) or malformed JSON (unexpected)
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('JSON') || msg.includes('parse')) {
      console.error(chalk.yellow(`⚠️  Config parse error, using defaults: ${msg}`));
    }
    // Fallback to template-creator defaults
  }

  const result = await createIncrementTemplates({
    incrementId: resolvedId,
    title,
    description,
    projectId: options.project ?? configProjectName ?? path.basename(projectRoot),
    boardId: board,
    type,
    priority,
    projectRoot,
    autoId,
    name,
    withPlan,
    planned: resolvedPlanned,
    active,
  });

  if (!result.success) {
    if (json) {
      console.log(JSON.stringify({ success: false, error: result.error }));
    } else {
      console.error(chalk.red(`Failed to create increment: ${result.error}`));
    }
    throw new Error(result.error);
  }

  // Update resolvedId from result in case auto-id retry changed it
  const finalId = autoId
    ? path.basename(result.incrementPath)
    : resolvedId;

  // The SpecWithCode thread and the agent session now work on this increment.
  recordIncrementWork(result.incrementPath, { e: 'create' }, { sessionId: detectSessionId() });

  // Relationships: --supersedes abandons the old increment, --parent links up.
  const relations: string[] = [];
  const record = (result: { ok: boolean; message: string }) => {
    if (result.ok) relations.push(result.message);
    else console.error(chalk.yellow(`⚠️  ${result.message}`));
  };
  let superseded: string | undefined;
  if (supersedes) {
    const r = supersedeIncrement(projectRoot, supersedes, finalId);
    if (r.ok && r.resolved) superseded = r.resolved;
    record(r);
  }
  if (parent) record(setParentIncrement(projectRoot, finalId, parent));

  // Await post-increment-planning hooks to ensure GitHub/JIRA/ADO sync completes
  try {
    await LifecycleHookDispatcher.onIncrementPlanned(projectRoot, finalId);
  } catch (error: any) {
    // Log but don't fail increment creation
    console.error(chalk.yellow(`⚠️  Post-planning sync warning: ${error.message}`));
  }

  // Opt-in (git.autoCommitIncrement): commit the new folder's own files, and the
  // superseded increment's, so the plan reaches other machines.
  const commit = autoCommitIncrement(projectRoot, result.incrementPath, {
    incrementId: finalId,
    action: 'create',
    commit: options.commit,
    alsoDirs: superseded ? [path.join(projectRoot, '.specweave', 'increments', superseded)] : [],
  });
  for (const w of commit.warnings) console.error(chalk.yellow(`warning: ${w}`));

  if (json) {
    console.log(JSON.stringify({
      success: true,
      incrementPath: result.incrementPath,
      createdFiles: result.createdFiles,
      nextSteps: result.nextSteps,
      decide: deepInterview ?? 'critical',
      ...(relations.length ? { relations } : {}),
      ...(commit.status === 'off' ? {} : { commit: { status: commit.status, sha: commit.sha, subject: commit.subject, pushed: commit.pushed } }),
    }));
  } else {
    console.log(chalk.green(`\nIncrement created: ${finalId} (${resolvedPlanned ? 'planned' : 'active'})`));
    console.log(`  Path: ${result.incrementPath}`);
    console.log(`  Files: ${result.createdFiles.join(', ')}`);
    for (const r of relations) console.log(`  ${r}`);
    const committed = describeAutoCommit(commit);
    if (committed) console.log(`  ${committed}`);
    console.log(`  Decide: ${deepInterview ?? 'critical'} (planning.deepInterview; sw-grill-me interviews in full)`);
    console.log(chalk.blue('\nNext steps:'));
    result.nextSteps.forEach((step, i) => {
      console.log(`  ${i + 1}. ${step}`);
    });
  }
}
