import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  applyProjectDefault, autocompactCommand, autocompactStatus, codexCompactLimit, effectiveWindow, parseEnvWindow, parseWindow,
} from '../../../../src/cli/commands/autocompact.js';

let home: string;
let proj: string;

const userFile = () => path.join(home, '.claude', 'settings.json');
const projectFile = () => path.join(proj, '.claude', 'settings.json');
const localFile = () => path.join(proj, '.claude', 'settings.local.json');
const said = () => vi.mocked(process.stdout.write).mock.calls.map((c) => String(c[0])).join('');
const write = (file: string, data: unknown) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data));
};
const read = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'));

beforeEach(() => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-autocompact-'));
  home = path.join(base, 'home');
  proj = path.join(base, 'proj');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(proj, { recursive: true });
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(path.dirname(home), { recursive: true, force: true });
});

describe('parseWindow', () => {
  it.each([['400k', 400000], ['400000', 400000], ['1M', 1000000], ['250_000', 250000], ['0.5m', 500000]])('%s → %d', (v, n) => {
    expect(parseWindow(v)).toBe(n);
  });
  it.each(['99k', '1.5M', 'auto', 'big', '', '400'])('rejects %s', (v) => {
    expect(parseWindow(v)).toBeUndefined();
  });
});

describe('parseEnvWindow', () => {
  // Claude Code 2.1.333: 200 "reads as 200 tokens, so Claude Code treats it as the 100k minimum";
  // 2000000 is "capped to 1m by model"; abc "isn't a usable size, so Claude Code ignores it".
  it.each([['200', 100000], ['200k', 200000], ['700000', 700000], ['2000000', 1000000]])('%s → %d', (v, n) => {
    expect(parseEnvWindow(v)).toBe(n);
  });
  it.each(['abc', 'auto', ''])('ignores %s', (v) => {
    expect(parseEnvWindow(v)).toBeUndefined();
  });
});

describe('effectiveWindow', () => {
  it('is Claude Code\'s own window when nothing is set', () => {
    expect(effectiveWindow(home, proj, {})).toEqual({ source: 'auto', byModel: {}, overridden: {} });
  });

  it('lets a higher settings file replace the window and the per-model values below it', () => {
    write(userFile(), { autoCompactWindow: 300000, modelSettings: { 'claude-opus-5-5': { autoCompactWindow: 600000 } } });
    expect(effectiveWindow(home, proj, {})).toEqual({ window: 300000, source: 'user', byModel: { 'claude-opus-5-5': 600000 }, overridden: {} });
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(effectiveWindow(home, proj, {})).toEqual({ window: 400000, source: 'project', byModel: {}, overridden: { 'claude-opus-5-5': 600000 } });
  });

  it('puts a per-model value back in force when a file above the window sets it again', () => {
    write(userFile(), { modelSettings: { a: { autoCompactWindow: 1000000 }, b: { autoCompactWindow: 'auto' } } });
    write(projectFile(), { autoCompactWindow: 400000 });
    write(localFile(), { modelSettings: { a: { autoCompactWindow: 800000 } } });
    expect(effectiveWindow(home, proj, {})).toEqual({ window: 400000, source: 'project', byModel: { a: 800000 }, overridden: { b: 'auto' } });
  });

  it('lets the local file replace the project window', () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    write(localFile(), { autoCompactWindow: 1000000 });
    expect(effectiveWindow(home, proj, {})).toMatchObject({ window: 1000000, source: 'local' });
  });

  it('keeps lower per-model values when a higher file only sets per-model values', () => {
    write(userFile(), { modelSettings: { a: { autoCompactWindow: 'auto' } } });
    write(projectFile(), { modelSettings: { b: { autoCompactWindow: 500000 } } });
    expect(effectiveWindow(home, proj, {}).byModel).toEqual({ a: 'auto', b: 500000 });
  });

  it('gives the environment variable the last word', () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '700000' })).toEqual({ window: 700000, source: 'env', byModel: {}, overridden: {} });
  });

  it('reads the environment variable as Claude Code does: a too-small value is 100K, an unusable one is ignored', () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '200' })).toMatchObject({ window: 100000, source: 'env' });
    expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: 'abc' })).toMatchObject({ window: 400000, source: 'project' });
  });
});

describe('autocompact on | off', () => {
  it('sets 400K in the user settings and keeps everything else there', async () => {
    write(userFile(), { theme: 'dark', hooks: { Stop: [] } });
    expect(await autocompactCommand('on', { home, cwd: proj, env: {} })).toBe(0);
    expect(read(userFile())).toEqual({ theme: 'dark', hooks: { Stop: [] }, autoCompactWindow: 400000 });
    expect(await autocompactCommand('off', { home, cwd: proj, env: {} })).toBe(0);
    expect(read(userFile())).toEqual({ theme: 'dark', hooks: { Stop: [] } });
  });

  it('writes the project file with --project and a custom window with --at', async () => {
    expect(await autocompactCommand('on', { home, cwd: proj, project: true, at: '600k', env: {} })).toBe(0);
    expect(read(projectFile())).toEqual({ autoCompactWindow: 600000 });
    expect(fs.existsSync(userFile())).toBe(false);
  });

  it('refuses an out-of-range window and leaves malformed settings alone', async () => {
    expect(await autocompactCommand('on', { home, cwd: proj, at: '2M', env: {} })).toBe(2);
    expect(fs.existsSync(userFile())).toBe(false);
    write(userFile(), '{ not json');
    expect(await autocompactCommand('on', { home, cwd: proj, env: {} })).toBe(1);
    expect(fs.readFileSync(userFile(), 'utf8')).toBe('{ not json');
  });
});

describe('autocompact --local', () => {
  it('writes and clears the local file, above the project pin, and keeps its other keys', async () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    write(localFile(), { permissions: { allow: ['Bash(ls)'] } });
    expect(await autocompactCommand('on', { home, cwd: proj, local: true, at: '1m', env: {} })).toBe(0);
    expect(read(localFile())).toEqual({ permissions: { allow: ['Bash(ls)'] }, autoCompactWindow: 1000000 });
    expect(read(projectFile())).toEqual({ autoCompactWindow: 400000 });
    expect(fs.existsSync(userFile())).toBe(false);
    expect(said()).toContain('compacts at 1M tokens (.claude/settings.local.json');
    expect(effectiveWindow(home, proj, {})).toMatchObject({ window: 1000000, source: 'local' });
    expect(await autocompactCommand('off', { home, cwd: proj, local: true, env: {} })).toBe(0);
    expect(read(localFile())).toEqual({ permissions: { allow: ['Bash(ls)'] } });
    expect(effectiveWindow(home, proj, {})).toMatchObject({ window: 400000, source: 'project' });
  });

  it('refuses --project with --local and writes nothing', async () => {
    expect(await autocompactCommand('on', { home, cwd: proj, project: true, local: true, env: {} })).toBe(2);
    expect(fs.existsSync(projectFile())).toBe(false);
    expect(fs.existsSync(localFile())).toBe(false);
  });

  it('says when git does not ignore the local file, and stays quiet when it does', async () => {
    const { spawnSync } = await import('child_process');
    if (spawnSync('git', ['init', '-q', proj]).status !== 0) return; // no git on this machine
    // Only this repository's own ignore rules count, not the machine's global ones.
    vi.stubEnv('GIT_CONFIG_GLOBAL', os.devNull);
    vi.stubEnv('XDG_CONFIG_HOME', path.dirname(home));
    await autocompactCommand('on', { home, cwd: proj, local: true, env: {} });
    expect(said()).toContain('not ignored by git');
    vi.mocked(process.stdout.write).mockClear();
    fs.writeFileSync(path.join(proj, '.gitignore'), '.claude/settings.local.json\n');
    await autocompactCommand('on', { home, cwd: proj, local: true, env: {} });
    expect(said()).not.toContain('not ignored by git');
  });
});

describe('a window a higher file overrides', () => {
  it('says which file still decides instead of claiming the new window', async () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(await autocompactCommand('on', { home, cwd: proj, at: '1m', env: {} })).toBe(0);
    expect(read(userFile())).toEqual({ autoCompactWindow: 1000000 });
    const out = said();
    expect(out).not.toContain('now compacts at 1M');
    expect(out).toContain(`${projectFile()} still decides in this project (400K)`);
    expect(out).toContain('specweave autocompact on --local --at 1M');
  });

  it('reports the write plainly when the file above holds the same window', async () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(await autocompactCommand('on', { home, cwd: proj, env: {} })).toBe(0);
    expect(said()).toContain('now compacts at 400K tokens');
    expect(said()).not.toContain('still decides');
  });

  it('prints a command that reads back to the exact saved value', () => {
    write(userFile(), { modelSettings: { m: { autoCompactWindow: 250500 } } });
    write(projectFile(), { autoCompactWindow: 400000 });
    const line = autocompactStatus(home, proj, {}).find((l) => l.includes('not in force'))!;
    expect(line).toContain('--at 250500');
    expect(parseWindow('250500')).toBe(250500);
  });
});

describe('applyProjectDefault', () => {
  it('adds 400K once and never overrides a window already chosen', () => {
    expect(applyProjectDefault(proj)).toMatch(/400K/);
    expect(read(projectFile())).toEqual({ autoCompactWindow: 400000 });
    write(projectFile(), { autoCompactWindow: 800000, permissions: {} });
    expect(applyProjectDefault(proj)).toBeUndefined();
    expect(read(projectFile())).toEqual({ autoCompactWindow: 800000, permissions: {} });
  });
});

describe('status', () => {
  it('gives both of Claude Code\'s defaults when nothing is set', () => {
    const [first] = autocompactStatus(home, proj, {});
    expect(first).toContain('picks its own window');
    expect(first).toContain('From Claude Code 2.1.334 that is near 400K tokens on most current 1M-context models (rolling out)');
    expect(first).toContain('older versions wait until about 967K');
  });

  it('names a /autocompact value the project pin replaces and the command that keeps it', () => {
    // Claude Code 2.1.333 under this layout: "set to 1m tokens, but a higher-priority override is active (400k tokens)".
    write(userFile(), { modelSettings: { 'claude-opus-5-5': { autoCompactWindow: 1000000 }, 'claude-fable-5-2': { autoCompactWindow: 'auto' } } });
    write(projectFile(), { autoCompactWindow: 400000 });
    const lines = autocompactStatus(home, proj, {});
    expect(lines[0]).toContain('400K');
    expect(lines).toContain(`  claude-opus-5-5: /autocompact 1M is saved but not in force here; ${projectFile()} replaces it. To keep 1M in this project: specweave autocompact on --local --at 1M`);
    expect(lines).toContain(`  claude-fable-5-2: /autocompact auto is saved but not in force here; ${projectFile()} replaces it.`);
    expect(parseWindow('1M')).toBe(1000000);
  });

  it('stays quiet about a saved value the window above already equals', () => {
    write(userFile(), { modelSettings: { 'claude-opus-5-5': { autoCompactWindow: 1000000 } } });
    write(localFile(), { autoCompactWindow: 1000000 });
    expect(autocompactStatus(home, proj, {}).join('\n')).not.toContain('not in force');
  });

  it('says a saved value is not in force while the environment variable is set', () => {
    write(userFile(), { modelSettings: { 'claude-opus-5-5': { autoCompactWindow: 1000000 } } });
    const lines = autocompactStatus(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '300k' });
    expect(lines[0]).toContain('300K');
    expect(lines).toContain('  claude-opus-5-5: /autocompact 1M is saved but not in force while CLAUDE_CODE_AUTO_COMPACT_WINDOW is set.');
  });

  it('names the source and the Codex cap', () => {
    write(userFile(), { autoCompactWindow: 400000 });
    write(path.join(home, '.codex', 'config.toml'), 'model = "gpt"\nmodel_auto_compact_token_limit = 250000\n[profiles.x]\n');
    const lines = autocompactStatus(home, proj, {});
    expect(lines[0]).toContain('400K');
    expect(lines[0]).toContain(userFile());
    expect(lines.at(-1)).toContain('250K');
    expect(codexCompactLimit(home)).toBe(250000);
  });

  it('ignores a Codex limit inside a profile table', () => {
    write(path.join(home, '.codex', 'config.toml'), '[profiles.x]\nmodel_auto_compact_token_limit = 250000\n');
    expect(codexCompactLimit(home)).toBeUndefined();
  });
});
