/**
 * The repo-root `skills/` folder is the one source of every SpecWeave skill:
 * the Claude plugin copies and the project copies init installs are generated
 * from it.
 *
 * These tests pin two things:
 *  1. the portability contract (scripts/lint-standalone-skills.mjs);
 *  2. that the formats the skills document are the formats the CLI actually
 *     writes and parses — the ledger line, the spec.md task line and the
 *     handoff sections come from src/, so a drift in either direction fails
 *     here instead of in a user's repo.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { parseLedger, formatLedgerLine, type LedgerEvent } from '../../../src/core/tasks/ledger.js';
import { loadTaskBoard } from '../../../src/core/tasks/task-board.js';
import { HANDOFF_SECTION_ORDER, DOC_FORMAT_MARKER } from '../../../src/core/session/handoff-doc-format.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SKILLS_DIR = path.join(REPO_ROOT, 'skills');
const LINTER = path.join(REPO_ROOT, 'scripts', 'lint-standalone-skills.mjs');
const EXPECTED_SKILLS = [
  'sw-auto', 'sw-do', 'sw-done', 'sw-glossary', 'sw-grill-me', 'sw-handoff', 'sw-increment',
  'sw-jev', 'sw-project', 'sw-review', 'sw-sync',
];

const read = (name: string): string => fs.readFileSync(path.join(SKILLS_DIR, name, 'SKILL.md'), 'utf-8');

/** Every fenced block of a given language, joined. */
function fenced(content: string, lang: string): string[] {
  const blocks: string[] = [];
  const lines = content.split('\n');
  let open: { fence: string; start: number } | null = null;
  lines.forEach((line, i) => {
    const m = line.match(/^(`{3,})(.*)$/);
    if (!m) return;
    if (open && m[1].length >= open.fence.length && m[2].trim() === '') {
      blocks.push(lines.slice(open.start, i).join('\n'));
      open = null;
    } else if (!open && m[2].trim().toLowerCase() === lang) {
      open = { fence: m[1], start: i + 1 };
    }
  });
  return blocks;
}

const tmpDirs: string[] = [];
afterEach(() => {
  while (tmpDirs.length) fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

describe('standalone skills (skills/)', () => {
  it('ships exactly the 11 skills plus a README and the catalog', () => {
    const dirs = fs.readdirSync(SKILLS_DIR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
    expect(dirs).toEqual(EXPECTED_SKILLS);
    expect(fs.existsSync(path.join(SKILLS_DIR, 'README.md'))).toBe(true);
    const catalog = JSON.parse(fs.readFileSync(path.join(SKILLS_DIR, 'catalog.json'), 'utf-8')) as {
      core: string[];
      optional: Array<{ name: string }>;
    };
    expect([...catalog.core, ...catalog.optional.map((o) => o.name)].map((n) => `sw-${n}`).sort()).toEqual(EXPECTED_SKILLS);
  });

  it('sw-auto is user-invoked only, in every tool', () => {
    expect(fs.readFileSync(path.join(SKILLS_DIR, 'sw-auto', 'SKILL.md'), 'utf-8')).toMatch(/^disable-model-invocation: true$/m);
    expect(fs.readFileSync(path.join(SKILLS_DIR, 'sw-auto', 'agents', 'openai.yaml'), 'utf-8')).toMatch(/allow_implicit_invocation: false/);
  });

  it('passes the portability lint', () => {
    // Throws with the findings attached when the linter exits non-zero.
    const out = execFileSync(process.execPath, [LINTER], { cwd: REPO_ROOT, encoding: 'utf-8' });
    expect(out).toContain('OK');
  });

  it('lint catches a too-long description, a pinned name and a PowerShell append', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-skills-'));
    tmpDirs.push(dir);
    fs.mkdirSync(path.join(dir, 'sw-bad'));
    fs.writeFileSync(
      path.join(dir, 'sw-bad', 'SKILL.md'),
      ['---', 'name: sw-bad', `description: ${'x'.repeat(220)}`, '---', '', '# bad', '',
       'specweave task list — manual path below', '', '```powershell', "'x' >> file.jsonl", '```', ''].join('\n'),
    );
    fs.writeFileSync(path.join(dir, 'README.md'), 'nothing useful\n');

    let stderr = '';
    try {
      execFileSync(process.execPath, [LINTER, dir], { cwd: REPO_ROOT, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
      throw new Error('linter should have failed');
    } catch (e) {
      stderr = String((e as { stderr?: string }).stderr ?? '');
    }
    expect(stderr).toContain('description is 220 chars');
    expect(stderr).toContain('must not pin `name:`');
    expect(stderr).toMatch(/PowerShell redirect/);
    expect(stderr).toContain('no install line for sw-bad');
  });

  it('no skill uses a Claude-only tool call, so every tool can run it', () => {
    for (const name of EXPECTED_SKILLS) {
      const body = read(name);
      expect(body, name).not.toMatch(/\b(Skill|Task|SendMessage|TeamCreate)\(\s*\{/);
      expect(body, name).not.toMatch(/\/sw:[a-z]/);
    }
  });

  it('sw-increment takes its own recommendation and asks only what is hard to undo', () => {
    const decide = read('sw-increment').split('## Decide')[1]!.split('## Create it')[0]!.replace(/\s+/g, ' ');
    expect(decide).toContain('reversible: take your recommendation');
    expect(decide).toContain('hard to undo and important: money, public posts, data, access, unique work');
    expect(decide).toContain('Never ask to approve the plan, a task, a review or the next step.');
    expect(decide).toContain('Plan and build everything that does not depend on the answer');
    expect(decide).toContain('list every default');
  });

  it('sw-handoff teaches the two-word handoff and pickup', () => {
    const handoff = read('sw-handoff');
    expect(handoff).toContain('specweave handoff --reason');
    expect(handoff).toContain('specweave pickup');
    expect(handoff).toMatch(/"pick up"/);
  });

  it('lint catches a bash block that writes a file with no PowerShell sibling', async () => {
    const { lintSkill } = (await import('../../../scripts/lint-standalone-skills.mjs')) as {
      lintSkill: (dir: string) => string[];
    };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-bashwrite-'));
    tmpDirs.push(dir);
    const skill = path.join(dir, 'sw-bad');
    fs.mkdirSync(skill);
    const head = ['---', 'description: x', 'argument-hint: "[x]"', '---', '', '# bad', '',
      'specweave handoff — manual path below', ''];
    const bash = ['```bash', '{ git diff HEAD; git diff --cached; } > handoff.diff', '```', ''];
    fs.writeFileSync(path.join(skill, 'SKILL.md'), [...head, ...bash].join('\n'));
    expect(lintSkill(skill).join('\n')).toMatch(/writes a file but has no PowerShell sibling/);

    const ps = ['```powershell', "$d = (git diff HEAD | Out-String)",
      "[IO.File]::WriteAllText('handoff.diff', $d, [Text.UTF8Encoding]::new($false))", '```', ''];
    fs.writeFileSync(path.join(skill, 'SKILL.md'), [...head, ...bash, ...ps].join('\n'));
    expect(lintSkill(skill).join('\n')).not.toMatch(/PowerShell sibling/);
  });

  it('skills/README.md installs standalone skills by their canonical path, and no template drifts from it', () => {
    const readme = fs.readFileSync(path.join(REPO_ROOT, 'skills', 'README.md'), 'utf-8');
    expect(readme).toContain('npx vskill install anton-abyzov/specweave/sw-do');
    const tpl = fs.readFileSync(path.join(REPO_ROOT, 'src', 'templates', 'AGENTS.md.template'), 'utf-8');
    expect(tpl).not.toMatch(/anton-abyzov\/specweave\/skills\/sw-/);
  });

  it('lint rejects a template install ref that drifts from the skill folder layout', async () => {
    const { lintTemplateInstallRefs } = (await import('../../../scripts/lint-standalone-skills.mjs')) as {
      lintTemplateInstallRefs: (dir: string, skills: string[]) => string[];
    };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-tpl-'));
    tmpDirs.push(dir);
    fs.writeFileSync(
      path.join(dir, 'AGENTS.md.template'),
      ['`npx vskill install anton-abyzov/specweave/skills/sw-do`', '`npx vskill install anton-abyzov/specweave/sw-nope`', ''].join('\n'),
    );
    const errors = lintTemplateInstallRefs(dir, EXPECTED_SKILLS);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain('no extra path segment');
    expect(errors[1]).toContain('not a standalone skill directory');

    fs.writeFileSync(path.join(dir, 'AGENTS.md.template'), '`npx vskill install anton-abyzov/specweave/sw-do`\n');
    expect(lintTemplateInstallRefs(dir, EXPECTED_SKILLS)).toEqual([]);
  });
});

describe('documented formats match the CLI', () => {
  it('every ledger example round-trips through the real parser byte-for-byte', () => {
    const examples: string[] = [];
    for (const name of EXPECTED_SKILLS) {
      // Skip `<placeholder>` examples — they are prose, not copyable lines.
      for (const m of read(name).match(/\{"t":[^{}]*\}/g) ?? []) {
        if (!m.includes('<')) examples.push(m);
      }
    }
    expect(examples.length).toBeGreaterThanOrEqual(4);

    const { events, malformed } = parseLedger(examples.join('\n') + '\n');
    expect(malformed).toBe(0);
    expect(events).toHaveLength(examples.length);
    // Key order + serialization must be identical to what `specweave task` writes.
    events.forEach((ev: LedgerEvent, i: number) => {
      expect(formatLedgerLine(ev)).toBe(examples[i] + '\n');
    });
  });

  it('the spec.md task format in sw-increment is what the board parser reads', () => {
    const block = fenced(read('sw-increment'), 'markdown').find((b) => b.includes('### T-01'));
    expect(block).toBeDefined();
    expect(block).toContain('## Acceptance Criteria');
    expect(block).toContain('## Tasks');

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-inc-'));
    tmpDirs.push(dir);
    // One-file increment: no tasks.md, the parser reads spec.md.
    fs.writeFileSync(path.join(dir, 'spec.md'), block! + '\n');

    const board = loadTaskBoard(dir);
    expect(board.tasks.map((t) => t.id)).toEqual(['T-01', 'T-02']);
    expect(board.tasks[0].acs).toContain('AC-01');
    expect(board.tasks[0].filesAffected).toContain('src/core/tasks/ledger.ts');
    expect(board.tasks[0].test).toBe('npm run test:e2e -- double-claim');
    expect(board.tasks.every((t) => t.state.status === 'open')).toBe(true);
  });

  it('no skill tells the agent to write tasks.md or tick AC boxes', () => {
    for (const name of EXPECTED_SKILLS) {
      const body = read(name);
      expect(body, name).not.toMatch(/tasks\.md/);
      expect(body, name).not.toMatch(/Tick the ACs|\[x\] AC-/);
    }
  });

  it('sw-handoff documents every handoff section, in order, with the current marker', () => {
    const handoff = read('sw-handoff');
    expect(handoff).toContain(DOC_FORMAT_MARKER);
    const positions = HANDOFF_SECTION_ORDER.map((s) => handoff.indexOf(`## ${s}`));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });
});
