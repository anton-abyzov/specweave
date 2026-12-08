import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { buildSync } from 'esbuild';
import { checkStagedCollisions, collisionKey, upstreamIncrements } from '../../../src/core/increment/duplicate-detector.js';
import { renderPreCommitHook } from '../../../src/cli/helpers/init/git-hooks-installer.js';

const roots: string[] = [];
let shimDir = '';
let hookFile = '';
const ENV = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.invalid' };
for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete (ENV as Record<string, unknown>)[key];

function scratch() { const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-staged-')); roots.push(root); return root; }
function git(root: string, ...args: string[]) { return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }); }
function inc(root: string, name: string, uuid = `${name}-uuid`) {
  const dir = path.join(root, '.specweave/increments', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ id: path.basename(name), uuid }) + '\n');
}
function commitAll(root: string, message: string) { git(root, 'add', '-A'); git(root, 'commit', '-q', '--no-verify', '-m', message); }
/** A remote, a clone with origin/main tracked, and an initial increment. */
function setup() {
  const base = scratch(), remote = path.join(base, 'remote.git'), a = path.join(base, 'a');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote], { env: ENV });
  execFileSync('git', ['clone', '-q', remote, a], { env: ENV, stdio: 'ignore' });
  git(a, 'checkout', '-q', '-b', 'main');
  fs.mkdirSync(path.join(a, '.specweave'), { recursive: true });
  fs.writeFileSync(path.join(a, '.specweave/config.json'), '{}\n');
  inc(a, '1558-y');
  commitAll(a, 'init');
  git(a, 'push', '-q', '-u', 'origin', 'main');
  return { base, remote, a };
}
function runHook(root: string, withCli: boolean) {
  const PATH = withCli ? `${shimDir}:${process.env.PATH}` : process.env.PATH!.split(':').filter((p) => !fs.existsSync(path.join(p, 'specweave'))).join(':');
  return spawnSync('sh', [hookFile], { cwd: root, env: { ...ENV, PATH }, encoding: 'utf8' });
}

beforeAll(() => {
  shimDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-staged-shim-'));
  const cli = path.join(shimDir, 'cli.cjs');
  buildSync({ stdin: { contents: `import { duplicatesCommand } from './src/cli/commands/duplicates.ts';
const args = process.argv.slice(2);
if (args[0] !== 'duplicates') { console.error('unknown command'); process.exit(1); }
process.exitCode = duplicatesCommand({ staged: args.includes('--staged'), probe: args.includes('--probe'), quiet: args.includes('--quiet'), json: args.includes('--json') });`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', outfile: cli, logLevel: 'silent' });
  fs.writeFileSync(path.join(shimDir, 'specweave'), `#!/bin/sh\nexec "${process.execPath}" "${cli}" "$@"\n`, { mode: 0o755 });
  hookFile = path.join(shimDir, 'pre-commit');
  fs.writeFileSync(hookFile, renderPreCommitHook(fs.readFileSync('src/templates/git-hooks/pre-commit.template', 'utf8')), { mode: 0o755 });
});
afterAll(() => { for (const root of [...roots, shimDir]) fs.rmSync(root, { recursive: true, force: true }); });

describe('collisionKey', () => {
  it('keys by number and suffix, ignoring padding and slug', () => {
    expect(collisionKey('0657-a')).toBe(collisionKey('657-b'));
    expect(collisionKey('0657E-a')).not.toBe(collisionKey('0657-a'));
    expect(collisionKey('0657e-a')).toBe(collisionKey('0657E-b'));
    expect(collisionKey('notes')).toBeNull();
  });
});

describe.each([['CLI', true], ['shell fallback', false]] as const)('pre-commit duplicate check (%s)', (_label, withCli) => {
  it('AC-01: an untracked duplicate warns but never blocks an unrelated commit', () => {
    const { a } = setup();
    inc(a, '1558-x', 'other');
    fs.writeFileSync(path.join(a, 'unrelated.txt'), 'x\n');
    git(a, 'add', 'unrelated.txt');
    const result = runHook(a, withCli);
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout + result.stderr).toMatch(/[Dd]uplicate increment number/);
    expect(result.stdout + result.stderr).toMatch(/1558/);
  });

  it('AC-02: a staged new folder colliding with HEAD exits 1 and names both folders', () => {
    const { a } = setup();
    inc(a, '1558-x', 'other');
    git(a, 'add', '.specweave/increments/1558-x');
    const result = runHook(a, withCli);
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toMatch(/1558-x/);
    expect(result.stdout + result.stderr).toMatch(/1558-y/);
  });

  it('AC-02: a staged new folder colliding with last-fetched origin/main exits 1', () => {
    const { base, remote, a } = setup();
    const b = path.join(base, 'b');
    execFileSync('git', ['clone', '-q', remote, b], { env: ENV, stdio: 'ignore' });
    inc(b, '1600-upstream'); commitAll(b, 'b adds 1600'); git(b, 'push', '-q', 'origin', 'main');
    git(a, 'fetch', '-q', 'origin');
    inc(a, '1600-local', 'mine');
    git(a, 'add', '-A');
    const result = runHook(a, withCli);
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toMatch(/1600-local/);
    expect(result.stdout + result.stderr).toMatch(/1600-upstream/);
  });

  it('allows new files in an existing increment, an archive move, a slug rename and a suffixed sibling', () => {
    const { a } = setup();
    fs.writeFileSync(path.join(a, '.specweave/increments/1558-y/spec.md'), '# more\n');
    git(a, 'add', '-A');
    expect(runHook(a, withCli).status).toBe(0);
    commitAll(a, 'more');
    git(a, 'push', '-q', 'origin', 'main');
    fs.mkdirSync(path.join(a, '.specweave/increments/_archive'), { recursive: true });
    git(a, 'mv', '.specweave/increments/1558-y', '.specweave/increments/_archive/1558-y');
    expect(runHook(a, withCli).status).toBe(0);
    commitAll(a, 'archive');
    git(a, 'mv', '.specweave/increments/_archive/1558-y', '.specweave/increments/_archive/1558-renamed');
    // origin/main still has 1558-y; the rename removes it from this commit's tree
    expect(runHook(a, withCli).status).toBe(0);
    inc(a, '1558E-imported');
    git(a, 'add', '-A');
    expect(runHook(a, withCli).status).toBe(0);
  });
});

describe('upstreamIncrements', () => {
  it('reads HEAD and remote-tracking trees, lifecycle dirs included, without a network call', () => {
    const { base, remote, a } = setup();
    const b = path.join(base, 'b');
    execFileSync('git', ['clone', '-q', remote, b], { env: ENV, stdio: 'ignore' });
    inc(b, '_backlog/1700-later'); commitAll(b, 'b'); git(b, 'push', '-q', 'origin', 'main');
    git(a, 'fetch', '-q', 'origin');
    fs.rmSync(remote, { recursive: true, force: true }); // offline from here on
    const names = upstreamIncrements(a).map((entry) => entry.name);
    expect(names).toContain('1558-y');
    expect(names).toContain('1700-later');
    expect(checkStagedCollisions(a).collisions).toEqual([]);
  });

  it('returns nothing for a repository without commits', () => {
    const root = scratch();
    git(root, 'init', '-q', '-b', 'main');
    expect(upstreamIncrements(root)).toEqual([]);
  });
});
