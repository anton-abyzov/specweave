import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { backfillAliases, EXIT_DEFERRED, EXIT_UPSTREAM_LOSER, findDuplicateGroups, fixDuplicates, renumberIncrement } from '../../../src/core/increment/renumber.js';
import { resolveIncrementId } from '../../../src/utils/resolve-increment-id.js';
import { resolveIncrement } from '../../../src/core/tasks/resolve-increment.js';
import { installHealHooks } from '../../../src/cli/helpers/init/git-hooks-installer.js';

const roots: string[] = [];
const ENV = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.invalid' };
afterEach(() => { for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true }); });
function scratch() { const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sw-renumber-'))); roots.push(root); return root; }
function git(root: string, ...args: string[]) { return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }); }
function inc(root: string, name: string, extra: Record<string, unknown> = {}) {
  const dir = path.join(root, '.specweave/increments', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ id: name, uuid: `uuid-${name}`, created: '2026-12-01T00:00:00Z', status: 'active', ...extra }) + '\n');
  fs.writeFileSync(path.join(dir, 'spec.md'), `# ${name}\n\nSee ${name}.\n`);
  return dir;
}
function commitAll(root: string, message: string) { git(root, 'add', '-A'); git(root, 'commit', '-q', '--no-verify', '-m', message); }
/** Like umb-sync-main.sh: fetch, mixed reset, restore tracked files, keep untracked. */
function sync(root: string) { git(root, 'fetch', '-q', 'origin'); git(root, 'reset', '-q', 'origin/main'); git(root, 'restore', '--worktree', '--', '.'); }
function meta(dir: string) { return JSON.parse(fs.readFileSync(path.join(dir, 'metadata.json'), 'utf8')); }
function names(root: string) { return fs.readdirSync(path.join(root, '.specweave/increments')).sort(); }

/** Clones A (this machine) and B (another machine) sharing one bare remote. */
function pair() {
  const base = scratch(), remote = path.join(base, 'remote.git'), a = path.join(base, 'a'), b = path.join(base, 'b');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  execFileSync('git', ['clone', '-q', remote, a], { stdio: 'ignore' });
  git(a, 'checkout', '-q', '-b', 'main');
  fs.mkdirSync(path.join(a, '.specweave'), { recursive: true });
  fs.writeFileSync(path.join(a, '.specweave/config.json'), '{}\n');
  inc(a, '1500-base');
  commitAll(a, 'base'); git(a, 'push', '-q', '-u', 'origin', 'main');
  git(remote, 'symbolic-ref', 'HEAD', 'refs/heads/main');
  execFileSync('git', ['clone', '-q', remote, b], { stdio: 'ignore' });
  return { base, remote, a, b };
}

describe('renumber: the December 8 replay (AC-06)', () => {
  it('local untracked 1558 and 1691 move to new numbers after upstream brings its own', () => {
    const { a, b } = pair();
    const home = scratch();
    inc(a, '1558-android-composer-input', { created: '2026-11-29T00:00:00Z' });
    inc(a, '1691-local-c');
    inc(b, '1558-upstream-b', { created: '2026-12-02T00:00:00Z' });
    inc(b, '1691-upstream-d');
    commitAll(b, 'b'); git(b, 'push', '-q', 'origin', 'main');
    // the sync: fetch, mixed reset onto origin, local folders stay untracked
    sync(a);
    const fix = fixDuplicates(a, { home });
    expect(fix.exitCode).toBe(0);
    expect(findDuplicateGroups(a)).toEqual([]);
    const after = names(a);
    expect(after).toContain('1558-upstream-b');
    expect(after).toContain('1691-upstream-d');
    expect(after).not.toContain('1558-android-composer-input');
    const moved = after.find((n) => n.endsWith('-android-composer-input'))!;
    expect(Number.parseInt(moved)).toBeGreaterThan(1691);
    expect(meta(path.join(a, '.specweave/increments', moved)).previousIds).toEqual(['1558-android-composer-input']);
    expect(meta(path.join(a, '.specweave/increments', moved)).uuid).toBe('uuid-1558-android-composer-input');
    expect(fs.readFileSync(path.join(a, '.specweave/increments', moved, 'spec.md'), 'utf8')).toContain(moved);
    expect(fs.readFileSync(path.join(a, '.specweave/increments', moved, 'ledger.jsonl'), 'utf8')).toMatch(/renumbered from 1558-android-composer-input/);
    // the old id still resolves for `specweave task` and `verify`
    expect(resolveIncrementId('1558-android-composer-input', a)).toBe(moved);
    expect(resolveIncrement(a, '1558-android-composer-input').id).toBe(moved);
    expect(resolveIncrementId('1558', a)).toBe('1558-upstream-b');
    // idempotent
    expect(fixDuplicates(a, { home }).results).toEqual([]);
  });
});

describe('renumber: winner rule and scope (AC-07)', () => {
  it('keeps the folder on origin/main, whatever the dates say', () => {
    const { a, b } = pair();
    inc(a, '1600-local', { created: '2020-01-01T00:00:00Z' });
    inc(b, '1600-upstream', { created: '2030-01-01T00:00:00Z' });
    commitAll(b, 'b'); git(b, 'push', '-q', 'origin', 'main'); sync(a);
    const [group] = findDuplicateGroups(a);
    expect(group.winner.name).toBe('1600-upstream');
    expect(group.losers.map((l) => l.name)).toEqual(['1600-local']);
  });

  it('two local-only folders: the earlier created wins, then the lower uuid', () => {
    const root = scratch();
    inc(root, '1700-late', { created: '2026-12-05T00:00:00Z', uuid: 'a' });
    inc(root, '1700-early', { created: '2026-12-01T00:00:00Z', uuid: 'z' });
    expect(findDuplicateGroups(root)[0].winner.name).toBe('1700-early');
  });

  it('never renames an upstream loser in --local-losers mode (exit 3)', () => {
    const { a, b } = pair();
    inc(b, '1650-first'); commitAll(b, 'first'); git(b, 'push', '-q', 'origin', 'main');
    git(b, 'checkout', '-q', '-b', 'feature');
    inc(b, '1650-second'); commitAll(b, 'second'); git(b, 'push', '-q', 'origin', 'feature');
    git(a, 'fetch', '-q', 'origin'); git(a, 'reset', '-q', '--hard', 'origin/main');
    inc(a, '1650-second');
    const fix = fixDuplicates(a, { home: scratch() });
    expect(fix.exitCode).toBe(EXIT_UPSTREAM_LOSER);
    expect(names(a)).toContain('1650-second');
  });

  it('defers while a fresh work session or ledger claim holds the loser (exit 2), files unchanged', () => {
    const root = scratch(), home = scratch();
    inc(root, '1800-winner', { created: '2026-12-01T00:00:00Z' });
    const loser = inc(root, '1800-busy', { created: '2026-12-02T00:00:00Z' });
    fs.mkdirSync(path.join(home, '.specweave/sessions'), { recursive: true });
    fs.writeFileSync(path.join(home, '.specweave/sessions/s1.json'), JSON.stringify({ version: 1, sessionId: 's1', kind: 'increment', incrementId: '1800-busy', root, event: 'claim', at: new Date().toISOString() }));
    const before = fs.readFileSync(path.join(loser, 'metadata.json'), 'utf8');
    const fix = fixDuplicates(root, { home });
    expect(fix.exitCode).toBe(EXIT_DEFERRED);
    expect(names(root)).toContain('1800-busy');
    expect(fs.readFileSync(path.join(loser, 'metadata.json'), 'utf8')).toBe(before);
    expect(JSON.parse(fs.readFileSync(path.join(root, '.specweave/state/pending-renumbers.json'), 'utf8'))[0].id).toBe('1800-busy');
    // a fresh ledger claim also defers
    fs.rmSync(path.join(home, '.specweave/sessions/s1.json'));
    fs.writeFileSync(path.join(loser, 'ledger.jsonl'), JSON.stringify({ t: 'T-01', e: 'claim', by: 'x', at: new Date().toISOString() }) + '\n');
    expect(fixDuplicates(root, { home }).exitCode).toBe(EXIT_DEFERRED);
    // --force overrides; the old claim no longer counts once it is stale
    expect(fixDuplicates(root, { home, force: true }).exitCode).toBe(0);
    expect(names(root).some((n) => n.endsWith('-busy') && n !== '1800-busy')).toBe(true);
    expect(fs.existsSync(path.join(root, '.specweave/state/pending-renumbers.json')) ? JSON.parse(fs.readFileSync(path.join(root, '.specweave/state/pending-renumbers.json'), 'utf8')) : []).toEqual([]);
  });

  it('picks the target through the allocator: past every fetched number, never a hand-picked one', () => {
    const { a, b } = pair();
    inc(b, '1900-upstream'); inc(b, '_archive/1950-upstream-archived');
    commitAll(b, 'b'); git(b, 'push', '-q', 'origin', 'main'); sync(a);
    inc(a, '1900-local');
    const fix = fixDuplicates(a, { home: scratch() });
    expect(fix.results[0].to).toBe('1951-local');
  });

  it('renames a tracked folder with git mv and can commit the rename', () => {
    const root = scratch(); git(root, 'init', '-q', '-b', 'main');
    git(root, 'config', 'user.name', 'T'); git(root, 'config', 'user.email', 't@example.invalid');
    inc(root, '2000-x'); commitAll(root, 'x');
    const result = renumberIncrement(root, '2000-x', { commit: true, home: scratch() });
    expect(result.to).toBe('2001-x');
    expect(git(root, 'log', '-1', '--format=%s').trim()).toBe('Renumber 2000-x to 2001-x');
    expect(git(root, 'status', '--porcelain').trim()).toBe('');
  });
});

describe('renumber: alias backfill and heal hooks', () => {
  it('backfills previousIds from renames in Git history', () => {
    const root = scratch(); git(root, 'init', '-q', '-b', 'main');
    inc(root, '1312-thing'); commitAll(root, 'add');
    git(root, 'mv', '.specweave/increments/1312-thing', '.specweave/increments/1332-thing'); commitAll(root, 'renumber');
    expect(backfillAliases(root, { dryRun: true })).toEqual([{ id: '1332-thing', previous: '1312-thing' }]);
    backfillAliases(root);
    expect(meta(path.join(root, '.specweave/increments/1332-thing')).previousIds).toEqual(['1312-thing']);
    expect(backfillAliases(root)).toEqual([]);
  });

  it('installs post-merge and post-rewrite heal hooks without replacing foreign ones', () => {
    const hooks = scratch();
    fs.writeFileSync(path.join(hooks, 'post-rewrite'), '#!/bin/sh\necho mine\n');
    expect(installHealHooks(hooks, path.resolve('src/templates'))).toEqual(['post-merge', 'pre-push']);
    expect(fs.readFileSync(path.join(hooks, 'pre-push'), 'utf8')).toMatch(/ids check --pre-push/);
    expect(fs.readFileSync(path.join(hooks, 'post-merge'), 'utf8')).toMatch(/renumber --fix-duplicates --local-losers/);
    expect(fs.readFileSync(path.join(hooks, 'post-rewrite'), 'utf8')).toBe('#!/bin/sh\necho mine\n');
  });
});
