import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true }); });

describe('CLI stdout stays machine-readable with duplicates on disk', () => {
  it('probe and --json print only their own output; the startup warning goes to stderr', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-cli-stdout-')); roots.push(root);
    fs.mkdirSync(path.join(root, '.specweave'), { recursive: true });
    fs.writeFileSync(path.join(root, '.specweave/config.json'), '{}\n');
    for (const name of ['0005-a', '0005-b']) fs.mkdirSync(path.join(root, '.specweave/increments', name), { recursive: true });
    const bin = path.resolve('bin/specweave.js');
    const run = (...args: string[]) => spawnSync(process.execPath, [bin, ...args], { cwd: root, encoding: 'utf8' });
    expect(run('renumber', '--probe').stdout).toBe('renumber-v1\n');
    expect(run('duplicates', '--probe').stdout).toBe('duplicates-v1\n');
    const json = run('duplicates', '--json');
    expect(JSON.parse(json.stdout).duplicates[0].folders.sort()).toEqual(['0005-a', '0005-b']);
    const other = run('task', 'list', '0005-a');
    expect(other.stdout).not.toMatch(/Duplicate increment\(s\) detected/);
    expect(other.stderr).toMatch(/Duplicate increment\(s\) detected/);
  });
});
