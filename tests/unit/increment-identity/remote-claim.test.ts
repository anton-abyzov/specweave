import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { buildSync } from 'esbuild';
import { classifyPushError } from '../../../src/core/increment/remote-claim.js';
import { readTickets, reservationScope, reserveIncrement } from '../../../src/core/increment/number-reservation.js';
import { idsPrePush, idsSync } from '../../../src/cli/commands/ids.js';
import { renumberIncrement } from '../../../src/core/increment/renumber.js';
import { resolveHookRoot } from '../../../src/utils/find-project-root.js';

const roots: string[] = [];
let workerDir = '', worker = '';
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.invalid' };
function scratch() { const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sw-claim-'))); roots.push(root); return root; }
function git(root: string, ...args: string[]) { return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
function config(root: string, numbering: Record<string, unknown>) {
  fs.mkdirSync(path.join(root, '.specweave'), { recursive: true });
  fs.writeFileSync(path.join(root, '.specweave/config.json'), JSON.stringify({ increment: { numbering } }) + '\n');
}
/** A bare remote and `count` clones of it, each with remote claims on. */
function clones(count: number, numbering: Record<string, unknown> = { remoteClaim: 'auto' }) {
  const base = scratch(), remote = path.join(base, 'remote.git');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote], { env: ENV });
  const seed = path.join(base, 'seed');
  execFileSync('git', ['clone', '-q', remote, seed], { stdio: 'ignore', env: ENV });
  config(seed, numbering);
  git(seed, 'add', '-A'); git(seed, 'commit', '-q', '-m', 'seed'); git(seed, 'push', '-q', 'origin', 'HEAD:main');
  const list = Array.from({ length: count }, (_, i) => {
    const dir = path.join(base, `c${i}`);
    execFileSync('git', ['clone', '-q', `file://${remote}`, dir], { stdio: 'ignore', env: ENV });
    // In-process commits (renumber --commit) use process.env, which CI gives no identity.
    git(dir, 'config', 'user.name', 'T'); git(dir, 'config', 'user.email', 't@example.invalid');
    return dir;
  });
  return { base, remote, clones: list };
}
function create(root: string, name: string): Promise<{ incrementPath: string; ms: number; stderr: string }> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const child = spawn(process.execPath, [worker, root, name], { stdio: ['ignore', 'pipe', 'pipe'], env: ENV });
    let stdout = '', stderr = '';
    child.stdout.on('data', (s) => stdout += s); child.stderr.on('data', (s) => stderr += s);
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code !== 0) return reject(new Error(stderr));
      try { resolve({ ...JSON.parse(stdout.trim().split('\n').at(-1)!), ms: Date.now() - started, stderr }); } catch (e) { reject(e); }
    });
  });
}
function claims(remote: string) {
  return git(remote, 'for-each-ref', '--format=%(refname) %(objectname)', 'refs/specweave/ids').split('\n').filter(Boolean)
    .map((line) => { const [ref, sha] = line.split(' '); return { number: Number(ref.split('/').pop()), body: JSON.parse(git(remote, 'log', '-1', '--format=%B', sha)) }; });
}

beforeAll(() => {
  workerDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-claim-worker-')); worker = path.join(workerDir, 'worker.cjs');
  buildSync({ stdin: { contents: `import { createIncrementTemplates } from './src/core/increment/template-creator.ts';
const [root,name]=process.argv.slice(2);
createIncrementTemplates({ projectRoot:root,projectId:'test',title:name,description:name,incrementId:'',autoId:true,name }).then(r=>{ if(!r.success){console.error(r.error);process.exit(1);} console.log(JSON.stringify(r)); });`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', outfile: worker, logLevel: 'silent' });
});
afterAll(() => fs.rmSync(workerDir, { recursive: true, force: true }));
afterEach(() => { for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true }); });

describe('classifyPushError', () => {
  it('counts only an existing ref as a lost race', () => {
    expect(classifyPushError('!\tabc:refs/specweave/ids/k/0001\t[rejected] (stale info)')).toBe('lost');
    expect(classifyPushError('remote: error: cannot lock ref \'refs/x\': reference already exists\n!\tabc:refs/x\t[remote rejected] (atomic transaction failed)')).toBe('lost');
    expect(classifyPushError('! [remote rejected] x -> refs/specweave/ids/k/0001 (pre-receive hook declined)')).toBe('unsupported');
    expect(classifyPushError('remote: Permission to x denied\nfatal: unable to access: The requested URL returned error: 403')).toBe('unsupported');
    expect(classifyPushError('fatal: unable to access: Could not resolve host')).toBe('offline');
    expect(classifyPushError('', true)).toBe('offline');
  });
});

describe('remote claims (AC-04)', () => {
  it('two clones creating 20 increments each at once get 40 distinct numbers, one matching claim each', async () => {
    const { remote, clones: [a, b] } = clones(2);
    const results = await Promise.all(Array.from({ length: 40 }, (_, i) => create(i % 2 ? b : a, `parallel-${i}`)));
    const numbers = results.map((r) => Number.parseInt(path.basename(r.incrementPath)));
    expect(new Set(numbers).size).toBe(40);
    const claimed = claims(remote);
    for (const r of results) {
      const meta = JSON.parse(fs.readFileSync(path.join(r.incrementPath, 'metadata.json'), 'utf8'));
      const mine = claimed.filter((c) => c.number === Number.parseInt(path.basename(r.incrementPath)));
      expect(mine).toHaveLength(1);
      expect(mine[0].body.uuid).toBe(meta.uuid);
    }
  }, 180000);

  it('an explicit id that another clone claimed throws DUPLICATE and never bumps', () => {
    const { clones: [a, b] } = clones(2);
    expect(reserveIncrement(a, { id: '0042-mine' }).claim).toBe('claimed');
    expect(() => reserveIncrement(b, { id: '0042-theirs' })).toThrow(/DUPLICATE.*\b0*42\b/);
  }, 60000);
});

describe('offline and refusals (AC-05)', () => {
  it('an unreachable remote returns within timeoutMs + 1 s as pending; ids sync promotes it; pre-push refuses until then', async () => {
    const server = net.createServer(() => { /* accept and never answer */ });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const port = (server.address() as net.AddressInfo).port;
    try {
      const { remote, clones: [a] } = clones(1, { remoteClaim: 'auto', timeoutMs: 1500 });
      git(a, 'remote', 'set-url', 'origin', `git://127.0.0.1:${port}/x.git`);
      const started = Date.now();
      const direct = reserveIncrement(a, { name: 'timing' });
      expect(Date.now() - started).toBeLessThan(1500 + 1000);
      expect(direct.claim).toBe('pending');
      const result = await create(a, 'offline');
      expect(result.stderr).toMatch(/provisional/);
      expect(readTickets(reservationScope(a)).map((t) => t.remote?.state)).toEqual(['pending', 'pending']);
      git(a, 'add', '-A'); git(a, 'commit', '-q', '--no-verify', '-m', 'offline increments');
      const stdin = `refs/heads/main ${git(a, 'rev-parse', 'HEAD')} refs/heads/main ${git(a, 'rev-parse', 'origin/main')}\n`;
      // offline: the gate cannot read claims and refuses
      const offlineErrors: string[] = [];
      expect(idsPrePush(a, 'origin', stdin, (l) => offlineErrors.push(l))).toBe(1);
      expect(offlineErrors.join('\n')).toMatch(/cannot list increment claims/);
      // back online: still refused while the tickets are pending
      git(a, 'remote', 'set-url', 'origin', `file://${remote}`);
      const errors: string[] = [];
      expect(idsPrePush(a, 'origin', stdin, (l) => errors.push(l))).toBe(1);
      expect(errors.join('\n')).toMatch(/is pending .*ids sync/);
      expect(idsSync(a, () => {})).toBe(0);
      expect(readTickets(reservationScope(a)).map((t) => t.remote?.state)).toEqual(['claimed', 'claimed']);
      expect(idsPrePush(a, 'origin', stdin, () => {})).toBe(0);
    } finally { server.close(); }
  }, 60000);

  it('ids sync renumbers a pending increment whose number was claimed elsewhere meanwhile', async () => {
    const { remote, clones: [a, b] } = clones(2);
    git(a, 'remote', 'set-url', 'origin', path.join(path.dirname(remote), 'missing.git'));
    const offline = await create(a, 'offline-a');
    expect(path.basename(offline.incrementPath)).toBe('0001-offline-a');
    await create(b, 'online-b'); // claims 0001
    git(a, 'remote', 'set-url', 'origin', `file://${remote}`);
    const lines: string[] = [];
    expect(idsSync(a, (l) => lines.push(l))).toBe(0);
    expect(lines.join('\n')).toMatch(/renumbered 0001-offline-a -> 0002-offline-a/);
    const meta = JSON.parse(fs.readFileSync(path.join(a, '.specweave/increments/0002-offline-a/metadata.json'), 'utf8'));
    expect(meta.previousIds).toEqual(['0001-offline-a']);
    expect(claims(remote).find((c) => c.number === 2)?.body.uuid).toBe(meta.uuid);
  }, 60000);

  it('ids sync commits the rename of a committed increment, and pre-push then accepts it', async () => {
    const { remote, clones: [a, b] } = clones(2);
    git(a, 'remote', 'set-url', 'origin', path.join(path.dirname(remote), 'missing.git'));
    await create(a, 'committed-a');
    git(a, 'add', '-A'); git(a, 'commit', '-q', '--no-verify', '-m', 'offline');
    await create(b, 'online-b');
    git(a, 'remote', 'set-url', 'origin', `file://${remote}`);
    expect(idsSync(a, () => {})).toBe(0);
    expect(git(a, 'status', '--porcelain', '--', '.specweave/increments')).toBe('');
    expect(git(a, 'ls-tree', '--name-only', 'HEAD', '.specweave/increments/')).toBe('.specweave/increments/0002-committed-a');
    const stdin = `refs/heads/main ${git(a, 'rev-parse', 'HEAD')} refs/heads/main ${git(a, 'rev-parse', 'origin/main')}\n`;
    const errs: string[] = [];
    expect(idsPrePush(a, 'origin', stdin, (l) => errs.push(l)), errs.join('\n')).toBe(0);
  }, 60000);

  it('pre-push claims an unclaimed increment (older CLI) and refuses one whose number another uuid holds', async () => {
    const { remote, clones: [a, b] } = clones(2);
    const legacy = path.join(a, '.specweave/increments/0007-legacy');
    fs.mkdirSync(legacy, { recursive: true });
    fs.writeFileSync(path.join(legacy, 'metadata.json'), JSON.stringify({ id: '0007-legacy', uuid: 'legacy-uuid' }) + '\n');
    git(a, 'add', '-A'); git(a, 'commit', '-q', '--no-verify', '-m', 'legacy');
    const stdinA = `refs/heads/main ${git(a, 'rev-parse', 'HEAD')} refs/heads/main ${git(a, 'rev-parse', 'origin/main')}\n`;
    expect(idsPrePush(a, 'origin', stdinA, () => {})).toBe(0);
    expect(claims(remote).find((c) => c.number === 7)?.body.uuid).toBe('legacy-uuid');
    const other = path.join(b, '.specweave/increments/0007-other');
    fs.mkdirSync(other, { recursive: true });
    fs.writeFileSync(path.join(other, 'metadata.json'), JSON.stringify({ id: '0007-other', uuid: 'other-uuid' }) + '\n');
    git(b, 'add', '-A'); git(b, 'commit', '-q', '--no-verify', '-m', 'other');
    const errors: string[] = [];
    expect(idsPrePush(b, 'origin', `refs/heads/main ${git(b, 'rev-parse', 'HEAD')} refs/heads/main ${git(b, 'rev-parse', 'origin/main')}\n`, (l) => errors.push(l))).toBe(1);
    expect(errors.join('\n')).toMatch(/0007-other lost number 0007 .*specweave renumber 0007-other --auto/);
  }, 60000);

  it('a new branch is compared with the default branch even without origin/HEAD (develop default)', async () => {
    const { remote, clones: [a] } = clones(1);
    git(a, 'push', '-q', 'origin', 'HEAD:develop');
    git(remote, 'symbolic-ref', 'HEAD', 'refs/heads/develop');
    git(a, 'push', '-q', 'origin', '--delete', 'main');
    git(a, 'fetch', '-q', '--prune', 'origin');
    git(a, 'remote', 'set-head', 'origin', '-d');
    git(a, 'checkout', '-q', '-b', 'feature', 'origin/develop');
    for (const name of ['0003-old-one', '0004-old-two']) {
      fs.mkdirSync(path.join(a, '.specweave/increments', name), { recursive: true });
      fs.writeFileSync(path.join(a, '.specweave/increments', name, 'metadata.json'), JSON.stringify({ id: name, uuid: `u-${name}` }) + '\n');
    }
    git(a, 'add', '-A'); git(a, 'commit', '-q', '--no-verify', '-m', 'old'); git(a, 'push', '-q', 'origin', 'HEAD:develop'); git(a, 'fetch', '-q', 'origin');
    fs.mkdirSync(path.join(a, '.specweave/increments/0005-new'), { recursive: true });
    fs.writeFileSync(path.join(a, '.specweave/increments/0005-new/metadata.json'), JSON.stringify({ id: '0005-new', uuid: 'u-new' }) + '\n');
    git(a, 'add', '-A'); git(a, 'commit', '-q', '--no-verify', '-m', 'new');
    const zero = '0'.repeat(40);
    expect(idsPrePush(a, 'origin', `refs/heads/feature ${git(a, 'rev-parse', 'HEAD')} refs/heads/feature ${zero}\n`, () => {})).toBe(0);
    expect(claims(remote).map((c) => c.number)).toEqual([5]);
  }, 60000);

  it('a protected-ref rejection stays pending, never bumps and pushes once', async () => {
    const { remote, clones: [a] } = clones(1);
    const log = path.join(path.dirname(remote), 'hook.log');
    fs.writeFileSync(path.join(remote, 'hooks/pre-receive'), `#!/bin/sh\necho call >> "${log}"\necho "refs/specweave is protected" >&2\nexit 1\n`, { mode: 0o755 });
    const result = await create(a, 'refused');
    expect(path.basename(result.incrementPath)).toBe('0001-refused');
    expect(readTickets(reservationScope(a))[0].remote?.state).toBe('pending');
    expect(fs.readFileSync(log, 'utf8').trim().split('\n')).toHaveLength(1);
  }, 60000);

  it('a renamed increment counts as added: pre-push claims its new number', () => {
    const { remote, clones: [a] } = clones(1);
    const dir = path.join(a, '.specweave/increments/0007-moved');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ id: '0007-moved', uuid: 'moved-uuid' }) + '\n');
    git(a, 'add', '-A'); git(a, 'commit', '-q', '--no-verify', '-m', 'seven'); git(a, 'push', '-q', '--no-verify', 'origin', 'HEAD:main');
    git(a, 'mv', '.specweave/increments/0007-moved', '.specweave/increments/0008-moved');
    git(a, 'commit', '-q', '--no-verify', '-m', 'move');
    const stdin = `refs/heads/main ${git(a, 'rev-parse', 'HEAD')} refs/heads/main ${git(a, 'rev-parse', 'origin/main')}\n`;
    expect(idsPrePush(a, 'origin', stdin, () => {})).toBe(0);
    expect(claims(remote).find((c) => c.number === 8)?.body.uuid).toBe('moved-uuid');
  }, 60000);

  it('0657 and 0657E claim separately at pre-push, and renumber keeps the suffix', () => {
    const { remote, clones: [a, b] } = clones(2);
    const add = (root: string, name: string) => {
      const dir = path.join(root, '.specweave/increments', name);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ id: name, uuid: `u-${name}` }) + '\n');
      git(root, 'add', '-A'); git(root, 'commit', '-q', '--no-verify', '-m', name);
      return `refs/heads/main ${git(root, 'rev-parse', 'HEAD')} refs/heads/main ${git(root, 'rev-parse', 'origin/main')}\n`;
    };
    expect(idsPrePush(a, 'origin', add(a, '0657-base'), () => {})).toBe(0);
    const errors: string[] = [];
    expect(idsPrePush(b, 'origin', add(b, '0657E-extension'), (l) => errors.push(l))).toBe(0);
    expect(errors).toEqual([]);
    const refs = git(remote, 'for-each-ref', '--format=%(refname:lstrip=-1)', 'refs/specweave/ids');
    expect(refs.split('\n').sort()).toEqual(['0657', '0657E']);
    const dir = path.join(a, '.specweave/increments/0003E-tail');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ id: '0003E-tail', uuid: 'tail-uuid' }) + '\n');
    expect(renumberIncrement(a, '0003E-tail', { force: true }).to).toMatch(/^\d{4}E-tail$/);
  }, 60000);

  it('a hook in a nested repository without .specweave judges nothing', () => {
    const umbrella = scratch();
    git(umbrella, 'init', '-q'); fs.mkdirSync(path.join(umbrella, '.specweave'));
    const nested = path.join(umbrella, 'repositories/x');
    fs.mkdirSync(nested, { recursive: true }); git(nested, 'init', '-q');
    expect(resolveHookRoot(nested)).toBeNull();
    expect(resolveHookRoot(umbrella)).toBe(umbrella);
  });

  it('a folder a merge commit brings is checked at pre-push', () => {
    const { clones: [a, b] } = clones(2);
    expect(reserveIncrement(b, { id: '0005-theirs' }).claim).toBe('claimed');
    git(a, 'checkout', '-q', '-b', 'side');
    fs.writeFileSync(path.join(a, 'side.txt'), 'x\n'); git(a, 'add', '-A'); git(a, 'commit', '-q', '-m', 'side');
    git(a, 'checkout', '-q', 'main');
    fs.writeFileSync(path.join(a, 'main.txt'), 'y\n'); git(a, 'add', '-A'); git(a, 'commit', '-q', '-m', 'main');
    git(a, 'merge', '-q', '--no-commit', '--no-ff', 'side');
    const dir = path.join(a, '.specweave/increments/0005-merge');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ id: '0005-merge', uuid: 'merge-uuid' }) + '\n');
    git(a, 'add', '-A'); git(a, 'commit', '-q', '--no-verify', '-m', 'merge');
    const errors: string[] = [];
    expect(idsPrePush(a, 'origin', `refs/heads/main ${git(a, 'rev-parse', 'HEAD')} refs/heads/main ${git(a, 'rev-parse', 'origin/main')}\n`, (l) => errors.push(l))).toBe(1);
    expect(errors.join('\n')).toMatch(/0005-merge lost number 0005/);
    // A new branch (no base) sees it too.
    expect(idsPrePush(a, 'origin', `refs/heads/x ${git(a, 'rev-parse', 'HEAD')} refs/heads/x ${'0'.repeat(40)}\n`, () => {})).toBe(1);
  }, 60000);

  it('a new branch off a non-standard default branch does not flag increments the remote has', () => {
    const { remote, clones: [a] } = clones(1);
    git(a, 'checkout', '-q', '-b', 'trunk');
    const dir = path.join(a, '.specweave/increments/0001-legacy');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ id: '0001-legacy' }) + '\n');
    git(a, 'add', '-A'); git(a, 'commit', '-q', '--no-verify', '-m', 'legacy'); git(a, 'push', '-q', '--no-verify', 'origin', 'trunk');
    git(a, 'remote', 'set-head', 'origin', '-d');
    git(a, 'checkout', '-q', '-b', 'feat');
    fs.writeFileSync(path.join(dir, 'notes.md'), 'n\n'); git(a, 'add', '-A'); git(a, 'commit', '-q', '--no-verify', '-m', 'notes');
    const errors: string[] = [];
    expect(idsPrePush(a, 'origin', `refs/heads/feat ${git(a, 'rev-parse', 'HEAD')} refs/heads/feat ${'0'.repeat(40)}\n`, (l) => errors.push(l)), errors.join('\n')).toBe(0);
    expect(git(remote, 'for-each-ref', 'refs/specweave/ids')).toBe('');
  }, 60000);

  it('a push of commits the remote already has (fast-forward, tag) claims nothing', () => {
    const { remote, clones: [a] } = clones(1);
    git(a, 'checkout', '-q', '-b', 'feature');
    const dir = path.join(a, '.specweave/increments/0001-legacy');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ id: '0001-legacy' }) + '\n');
    git(a, 'add', '-A'); git(a, 'commit', '-q', '--no-verify', '-m', 'legacy'); git(a, 'push', '-q', '--no-verify', 'origin', 'feature');
    git(a, 'checkout', '-q', 'main'); git(a, 'merge', '-q', '--ff-only', 'origin/feature');
    const errors: string[] = [];
    expect(idsPrePush(a, 'origin', `refs/heads/main ${git(a, 'rev-parse', 'HEAD')} refs/heads/main ${git(a, 'rev-parse', 'origin/main')}\n`, (l) => errors.push(l)), errors.join('\n')).toBe(0);
    git(a, 'tag', '-a', 'v1', 'origin/feature', '-m', 'v1');
    expect(idsPrePush(a, 'origin', `refs/tags/v1 ${git(a, 'rev-parse', 'v1')} refs/tags/v1 ${'0'.repeat(40)}\n`, () => {})).toBe(0);
    expect(git(remote, 'for-each-ref', 'refs/specweave/ids')).toBe('');
  }, 60000);

  it('renumbering a staged folder leaves the index matching the disk', () => {
    const { clones: [a] } = clones(1, { remoteClaim: 'off' });
    const dir = path.join(a, '.specweave/increments/0001-new');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ id: '0001-new', uuid: 'new-uuid' }) + '\n');
    fs.writeFileSync(path.join(dir, 'spec.md'), '# 0001-new\n');
    git(a, 'add', '-A');
    const to = renumberIncrement(a, '0001-new', { force: true }).to;
    expect(git(a, 'status', '--porcelain', '--', '.specweave/increments')).not.toMatch(/^.[MD?]/m);
    expect(JSON.parse(git(a, 'show', `:.specweave/increments/${to}/metadata.json`)).id).toBe(to);
  }, 60000);

  it('required mode fails closed when the remote is unreachable', () => {
    const { remote, clones: [a] } = clones(1, { remoteClaim: 'required', timeoutMs: 2000 });
    git(a, 'remote', 'set-url', 'origin', path.join(path.dirname(remote), 'missing.git'));
    expect(() => reserveIncrement(a, { name: 'strict' })).toThrow(/Cannot claim/);
  }, 60000);
});
