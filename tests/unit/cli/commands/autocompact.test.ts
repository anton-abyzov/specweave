import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { spawnSync } from 'child_process';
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

// Forms outside the grammar. Claude Code 2.1.333 accepts some of them by rules of its own
// (`250 000` is 250K, `550_700oops` is 550 tokens, `0.5junkm` is 500K, `0.00000001` is ignored).
const UNREAD_FORMS = [
  'abc', 'auto', '0', '-5', '0x100000', 'k', 'Infinity', '   ', '7e5', '1e6', '+700k', '.5m', '+.5M', '7e2k', '5.m', '1e3k',
  '700 k', '700kk', '1e-1m', '5e5.5', '1_0_0k', '7e5k', '200kb', '250_000', '250,000', '250 000', '550_700oops',
  '0.5junkm', '0.00000001', '400000.5', '0.0005k', '0.0000001m', '0k', '0.0m', '007k', '0400000', '4 00k', '400k!', '1m\n2m',
  // Plain-looking sizes Claude Code ignores (2^53 and up), and everything past the billion that was checked.
  '9007199254740992', '9'.repeat(309), `${'9'.repeat(306)}k`, '1000000001', '1001m', '1000000.001k', '999999999999', '9007199254740991',
  // Letters and spaces that only look like the plain ones: the Kelvin sign, a no-break space.
  '400\u212A', '\u00A0400k',
];

describe('parseEnvWindow', () => {
  // The accepted forms; each is what Claude Code 2.1.333 printed for that value of the variable.
  it.each([
    ['400000', 400000], ['1', 100000], ['200', 100000], ['99999', 100000], ['100000', 100000], ['700000', 700000],
    ['1000000', 1000000], ['1000001', 1000000], ['5000000', 1000000],
    ['200k', 200000], ['200K', 200000], ['400k', 400000], ['1m', 1000000], ['1M', 1000000], ['1000k', 1000000], ['2m', 1000000],
    ['0.5m', 500000], ['1.5m', 1000000], ['300.5k', 300500], ['250.5k', 250500], ['0.123456m', 123456],
    ['0.001k', 100000], ['1.5k', 100000], ['100.000k', 100000], ['0.100m', 100000], ['  300k ', 300000], ['\t400k', 400000], ['400k\n', 400000],
    ['10000000', 1000000], ['10m', 1000000], ['10000k', 1000000], ['100000000', 1000000], ['1000m', 1000000], ['1000000000', 1000000],
  ])('%s → %d', (v, n) => {
    expect(parseEnvWindow(v)).toBe(n);
  });
  it.each(UNREAD_FORMS)('does not guess at %j', (v) => {
    expect(parseEnvWindow(v)).toBe('unreadable');
  });
});

describe('effectiveWindow', () => {
  const opus = 'claude-opus-5-5';

  it('is Claude Code\'s own window when nothing is set', () => {
    expect(effectiveWindow(home, proj, {})).toEqual({ source: 'auto', byModel: {}, notInForce: [] });
  });

  it('lets a higher settings file replace the window and the per-model values below it', () => {
    write(userFile(), { autoCompactWindow: 300000, modelSettings: { [opus]: { autoCompactWindow: 600000 } } });
    const saved = { model: opus, window: 600000, layer: 'user' };
    expect(effectiveWindow(home, proj, {})).toEqual({ window: 300000, source: 'user', byModel: { [opus]: saved }, notInForce: [] });
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(effectiveWindow(home, proj, {})).toEqual({ window: 400000, source: 'project', byModel: {}, notInForce: [saved] });
  });

  it('keeps a per-model value in force when the same file also sets the window', () => {
    // Claude Code 2.1.333 with this local file reports "700k tokens (from settings)" for Opus 5.5.
    write(localFile(), { autoCompactWindow: 1000000, modelSettings: { [opus]: { autoCompactWindow: 700000 } } });
    const eff = effectiveWindow(home, proj, {});
    expect(eff).toMatchObject({ window: 1000000, source: 'local' });
    expect(eff.byModel[opus]).toEqual({ model: opus, window: 700000, layer: 'local' });
  });

  it('puts a per-model value back in force when a file above the window sets it again', () => {
    write(userFile(), { modelSettings: { a: { autoCompactWindow: 1000000 }, b: { autoCompactWindow: 'auto' } } });
    write(projectFile(), { autoCompactWindow: 400000 });
    write(localFile(), { modelSettings: { a: { autoCompactWindow: 800000 } } });
    const eff = effectiveWindow(home, proj, {});
    expect(eff).toMatchObject({ window: 400000, source: 'project' });
    expect(eff.byModel).toEqual({ a: { model: 'a', window: 800000, layer: 'local' } });
    expect(eff.notInForce).toEqual([{ model: 'a', window: 1000000, layer: 'user' }, { model: 'b', window: 'auto', layer: 'user' }]);
  });

  it('lets the local file replace the project window', () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    write(localFile(), { autoCompactWindow: 1000000 });
    expect(effectiveWindow(home, proj, {})).toMatchObject({ window: 1000000, source: 'local' });
  });

  it('keeps lower per-model values when a higher file only sets per-model values', () => {
    write(userFile(), { modelSettings: { a: { autoCompactWindow: 'auto' } } });
    write(projectFile(), { modelSettings: { b: { autoCompactWindow: 500000 } } });
    const eff = effectiveWindow(home, proj, {});
    expect(Object.fromEntries(Object.values(eff.byModel).map((m) => [m.model, m.window]))).toEqual({ a: 'auto', b: 500000 });
    expect(eff.notInForce).toEqual([]);
  });

  it('gives the environment variable the last word', () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '700000' }))
      .toEqual({ window: 700000, source: 'env', envFrom: 'shell', byModel: {}, notInForce: [] });
  });

  it('reads a too-small environment value as 100K', () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '200' })).toMatchObject({ window: 100000, source: 'env' });
  });

  it('treats an empty environment value as not set, in the shell or from a settings file', () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '' })).toEqual({ window: 400000, source: 'project', byModel: {}, notInForce: [] });
    write(projectFile(), { autoCompactWindow: 400000, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '' } });
    expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '300k' })).toEqual({ window: 400000, source: 'project', byModel: {}, notInForce: [] });
  });

  it('keeps a value it cannot read apart from "not set"', () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: 'abc' }))
      .toEqual({ window: 400000, source: 'project', byModel: {}, notInForce: [], envUnreadable: { shown: '"abc"', from: 'shell' } });
    write(projectFile(), { autoCompactWindow: 400000, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '0.5junkm' } });
    expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '300k' }).envUnreadable).toEqual({ shown: '"0.5junkm"', from: 'project' });
  });

  it('reads a JSON number in a settings file as its digits, and no other non-text value', () => {
    // Claude Code 2.1.333 reports 700k for `"env": {"CLAUDE_CODE_AUTO_COMPACT_WINDOW": 700000}`.
    write(projectFile(), { autoCompactWindow: 400000, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: 700000 } });
    expect(effectiveWindow(home, proj, {})).toMatchObject({ window: 700000, source: 'env', envFrom: 'project' });
    for (const [value, shown] of [[0.5, '0.5'], [1e21, '1e+21'], [true, 'true'], [null, 'null'], [['400k'], '["400k"]']] as const) {
      write(projectFile(), { autoCompactWindow: 400000, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: value } });
      expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '300k' }).envUnreadable, shown).toEqual({ shown, from: 'project' });
    }
  });

  it('reads a settings file value in place of a shell value it cannot read', () => {
    write(projectFile(), { autoCompactWindow: 400000, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '300k' } });
    expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '7e5' }))
      .toEqual({ window: 300000, source: 'env', envFrom: 'project', byModel: {}, notInForce: [] });
  });

  it('reads the variable from a settings file\'s env block, above the shell and the files below', () => {
    // Claude Code 2.1.333: a project "env" of 700k beats a local window of 1M, a shell value of 300k and a user "env" of 500k.
    write(userFile(), { env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '500k' } });
    write(projectFile(), { env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '700k' } });
    write(localFile(), { autoCompactWindow: 1000000 });
    expect(effectiveWindow(home, proj, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '300k' }))
      .toMatchObject({ window: 700000, source: 'env', envFrom: 'project' });
  });
});

describe('autocompact on | off', () => {
  it('sets 400K in the user settings and keeps everything else there', async () => {
    write(userFile(), { theme: 'dark', hooks: { Stop: [] } });
    expect(await autocompactCommand('on', { home, cwd: proj, env: {} })).toBe(0);
    expect(read(userFile())).toEqual({ theme: 'dark', hooks: { Stop: [] }, autoCompactWindow: 400000 });
    expect(said()).toContain(`Wrote 400K to ${userFile()}.`);
    expect(said()).toContain(`compacts at 400K tokens, or the model's window if smaller (from ${userFile()})`);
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

  it('off writes nothing when there is no window to remove, and still shows what decides', async () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(await autocompactCommand('off', { home, cwd: proj, local: true, env: {} })).toBe(0);
    expect(fs.existsSync(localFile())).toBe(false);
    expect(said()).toContain('nothing to remove');
    expect(said()).not.toContain('picks its own');
    expect(said()).toContain(`compacts at 400K tokens, or the model's window if smaller (from ${projectFile()})`);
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
    expect(said()).toContain('Wrote 1M to .claude/settings.local.json');
    expect(said()).not.toContain('not in force');
    expect(said()).toContain(`compacts at 1M tokens, or the model's window if smaller (from ${localFile()})`);
    expect(await autocompactCommand('off', { home, cwd: proj, local: true, env: {} })).toBe(0);
    expect(read(localFile())).toEqual({ permissions: { allow: ['Bash(ls)'] } });
    expect(effectiveWindow(home, proj, {})).toMatchObject({ window: 400000, source: 'project' });
  });

  it('refuses --project with --local and writes nothing', async () => {
    expect(await autocompactCommand('on', { home, cwd: proj, project: true, local: true, env: {} })).toBe(2);
    expect(fs.existsSync(projectFile())).toBe(false);
    expect(fs.existsSync(localFile())).toBe(false);
  });

  describe('in a git repository', () => {
    const git = (...args: string[]) => spawnSync('git', args, { cwd: proj }).status;
    let hasGit = false;
    beforeEach(() => {
      // Only this repository's own ignore rules count, not the machine's global ones.
      vi.stubEnv('GIT_CONFIG_GLOBAL', os.devNull);
      vi.stubEnv('XDG_CONFIG_HOME', path.dirname(home));
      hasGit = git('init', '-q') === 0;
    });

    it('says when git does not ignore the local file, and stays quiet when it does', async () => {
      if (!hasGit) return;
      await autocompactCommand('on', { home, cwd: proj, local: true, env: {} });
      expect(said()).toContain('not ignored by git');
      vi.mocked(process.stdout.write).mockClear();
      fs.writeFileSync(path.join(proj, '.gitignore'), '.claude/settings.local.json\n');
      await autocompactCommand('on', { home, cwd: proj, local: true, env: {} });
      expect(said()).not.toContain('git');
    });

    it('says when the local file is tracked, where ignoring it would not be enough', async () => {
      if (!hasGit) return;
      write(localFile(), {});
      fs.writeFileSync(path.join(proj, '.gitignore'), '.claude/settings.local.json\n');
      if (git('add', '-f', '.claude/settings.local.json') !== 0) return;
      await autocompactCommand('on', { home, cwd: proj, local: true, env: {} });
      expect(said()).toContain('tracked by git');
      expect(said()).toContain('git rm --cached .claude/settings.local.json');
    });
  });
});

describe('a write that something above overrides', () => {
  it('says which file still decides instead of claiming the new window', async () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(await autocompactCommand('on', { home, cwd: proj, at: '1m', env: {} })).toBe(0);
    expect(read(userFile())).toEqual({ autoCompactWindow: 1000000 });
    const out = said();
    expect(out).toContain(`Wrote 1M to ${userFile()}.`);
    expect(out).toContain(`It is not in force in this project: ${projectFile()} still decides (400K).`);
    expect(out).toContain('To use 1M here for every model without its own value: specweave autocompact on --local --at 1M');
    expect(out).not.toContain('would keep');
  });

  it('offers the local file only when it would win: not behind a variable', async () => {
    write(projectFile(), { autoCompactWindow: 400000, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '700k' } });
    expect(await autocompactCommand('on', { home, cwd: proj, at: '1m', env: {} })).toBe(0);
    expect(said()).toContain('It is not in force: CLAUDE_CODE_AUTO_COMPACT_WINDOW under "env"');
    expect(said()).not.toContain('specweave autocompact on --local');
  });

  it('reports the write plainly when the file above holds the same window', async () => {
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(await autocompactCommand('on', { home, cwd: proj, env: {} })).toBe(0);
    expect(said()).not.toContain('not in force');
  });

  it('never claims 1M for a model whose own value in the same file still decides', async () => {
    // Claude Code 2.1.333 keeps 700k for Opus 5.5 here; `on --local --at 1M` must not say otherwise.
    write(localFile(), { modelSettings: { 'claude-opus-5-5': { autoCompactWindow: 700000 } } });
    expect(await autocompactCommand('on', { home, cwd: proj, local: true, at: '1M', env: {} })).toBe(0);
    const out = said();
    expect(out).not.toContain('now compacts');
    expect(out).toContain(`  claude-opus-5-5: 700K tokens (set for that model in ${localFile()}; replaces the value above)`);
  });

  it('says the variable overrides the write, from the shell or from a settings file', async () => {
    expect(await autocompactCommand('on', { home, cwd: proj, local: true, at: '1M', env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '300k' } })).toBe(0);
    expect(said()).toContain('It is not in force: CLAUDE_CODE_AUTO_COMPACT_WINDOW in this shell overrides every settings file.');
    expect(said()).toContain('compacts at 300K tokens');
    vi.mocked(process.stdout.write).mockClear();
    write(projectFile(), { env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '700k' } });
    expect(await autocompactCommand('on', { home, cwd: proj, local: true, at: '1M', env: {} })).toBe(0);
    expect(said()).toContain(`It is not in force: CLAUDE_CODE_AUTO_COMPACT_WINDOW under "env" in ${projectFile()} overrides every settings file.`);
    expect(said()).toContain('compacts at 700K tokens');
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
  const opus = 'claude-opus-5-5';
  const status = (env: NodeJS.ProcessEnv = {}) => autocompactStatus(home, proj, env);

  it('gives both of Claude Code\'s defaults when nothing is set', () => {
    const [first] = status();
    expect(first).toContain('picks its own window');
    expect(first).toContain('From Claude Code 2.1.334 that is near 400K tokens on most current 1M-context models (rolling out)');
    expect(first).toContain('older versions wait until about 967K');
  });

  it('names a /autocompact value the project pin replaces and the command that keeps it', () => {
    // Claude Code 2.1.333 under this layout: "set to 1m tokens, but a higher-priority override is active (400k tokens)".
    write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 1000000 }, 'claude-fable-5-2': { autoCompactWindow: 'auto' } } });
    write(projectFile(), { autoCompactWindow: 400000 });
    const lines = status();
    expect(lines[0]).toContain('400K');
    expect(lines).toContain(`  ${opus}: 1M (set for that model in ${userFile()}) is not in force; ${projectFile()} replaces it. To keep 1M in this project: specweave autocompact on --local --at 1M`);
    expect(lines).toContain(`  claude-fable-5-2: auto (set for that model in ${userFile()}) is not in force; ${projectFile()} replaces it. To follow Claude Code's own window here: specweave autocompact off --project (for everyone who shares the project)`);
    expect(parseWindow('1M')).toBe(1000000);
  });

  it('the printed command really puts the saved value in force', async () => {
    write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 1000000 } } });
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(await autocompactCommand('on', { home, cwd: proj, local: true, at: '1M', env: {} })).toBe(0);
    expect(effectiveWindow(home, proj, {})).toMatchObject({ window: 1000000, source: 'local' });
    expect(status().join('\n')).not.toContain('not in force');
  });

  it('attributes each value to its own file and offers to restore only the saved one', () => {
    // A saved 1M, a project value of 800K for the same model, a local window of 600K.
    write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 1000000 } } });
    write(projectFile(), { modelSettings: { [opus]: { autoCompactWindow: 800000 } } });
    write(localFile(), { autoCompactWindow: 600000 });
    const lines = status();
    expect(lines).toContain(`  ${opus}: 1M (set for that model in ${userFile()}) is not in force; ${localFile()} replaces it. To keep 1M in this project: specweave autocompact on --local --at 1M`);
    expect(lines).toContain(`  ${opus}: 800K (set for that model in ${projectFile()}) is not in force; ${localFile()} replaces it.`);
  });

  it('names a per-model value in a higher file as what replaces the saved one', () => {
    write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 1000000 } } });
    write(localFile(), { modelSettings: { [opus]: { autoCompactWindow: 700000 } } });
    const lines = status();
    expect(lines).toContain(`  ${opus}: 700K tokens (set for that model in ${localFile()}; replaces the value above)`);
    // `on --local --at 1M` would not help: the local file's own value for the model still wins. No command is offered.
    expect(lines).toContain(`  ${opus}: 1M (set for that model in ${userFile()}) is not in force; the value for that model in ${localFile()} replaces it.`);
  });

  it('offers no command when the local file\'s value for the model would survive it', async () => {
    // Review round 2: a 400K project window and a local 700K for Opus. Claude Code 2.1.333 keeps 700k after `on --local --at 1M`.
    write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 1000000 } } });
    write(projectFile(), { autoCompactWindow: 400000 });
    write(localFile(), { modelSettings: { [opus]: { autoCompactWindow: 700000 } } });
    expect(status().join('\n')).not.toContain('specweave autocompact on');
    expect(await autocompactCommand('on', { home, cwd: proj, at: '1m', env: {} })).toBe(0);
    const out = said();
    expect(out).toContain(`It is not in force in this project: ${projectFile()} still decides (400K).`);
    expect(out).toContain('To use 1M here for every model without its own value: specweave autocompact on --local --at 1M');
    expect(out).toContain(`  ${opus} would keep 700K (set for that model in ${localFile()}).`);
  });

  it('offers no command for a saved auto when removing one window only exposes another', () => {
    // Review round 2: saved auto, a 400K project window and a 600K local one. `off --local` would leave 400K.
    write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 'auto' } } });
    write(projectFile(), { autoCompactWindow: 400000 });
    write(localFile(), { autoCompactWindow: 600000 });
    const line = status().find((l) => l.includes('not in force'))!;
    expect(line).toBe(`  ${opus}: auto (set for that model in ${userFile()}) is not in force; ${localFile()} replaces it.`);
  });

  it('offers `off --project` for a saved auto only when that alone restores it', () => {
    write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 'auto' } } });
    write(projectFile(), { autoCompactWindow: 400000 });
    expect(status().join('\n')).toContain('specweave autocompact off --project (for everyone who shares the project)');
    write(projectFile(), { autoCompactWindow: 400000, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '700k' } });
    expect(status().join('\n')).not.toContain('specweave autocompact off');
  });

  it('shows sizes exactly, as Claude Code does', () => {
    write(userFile(), { autoCompactWindow: 250500 });
    expect(status()[0]).toContain('compacts at 250.5K tokens');
  });

  it('points a saved auto under a local window at the local file', () => {
    write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 'auto' } } });
    write(localFile(), { autoCompactWindow: 600000 });
    expect(status().join('\n')).toContain('To follow Claude Code\'s own window here: specweave autocompact off --local');
  });

  it('stays quiet about a saved value the window above already equals', () => {
    write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 1000000 } } });
    write(localFile(), { autoCompactWindow: 1000000 });
    expect(status().join('\n')).not.toContain('not in force');
  });

  it('prints a command that reads back to the exact saved value', () => {
    write(userFile(), { modelSettings: { m: { autoCompactWindow: 250500 } } });
    write(projectFile(), { autoCompactWindow: 400000 });
    const line = status().find((l) => l.includes('not in force'))!;
    expect(line).toContain('--at 250500');
    expect(parseWindow('250500')).toBe(250500);
  });

  it('says a saved value is not in force while the environment variable is set, and where it is set', () => {
    write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 1000000 } } });
    let lines = status({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '300k' });
    expect(lines[0]).toContain('compacts at 300K tokens');
    expect(lines[0]).toContain('(from CLAUDE_CODE_AUTO_COMPACT_WINDOW in this shell)');
    expect(lines).toContain(`  ${opus}: 1M (set for that model in ${userFile()}) is not in force; CLAUDE_CODE_AUTO_COMPACT_WINDOW in this shell replaces it.`);
    write(projectFile(), { env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '700k' } });
    lines = status();
    expect(lines[0]).toContain(`(from CLAUDE_CODE_AUTO_COMPACT_WINDOW under "env" in ${projectFile()})`);
  });

  it('promises nothing about clearing the variable, since another override may be behind it', () => {
    // Review round 2: saved 1M, a 400K project window, project env 700k and shell 300k.
    // Removing the project's variable exposes 300K, and unsetting the shell's exposes 400K.
    write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 1000000 } } });
    write(projectFile(), { autoCompactWindow: 400000, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '700k' } });
    const lines = status({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '300k' });
    expect(lines[0]).toContain('compacts at 700K tokens');
    expect(lines).toContain(`  ${opus}: 1M (set for that model in ${userFile()}) is not in force; CLAUDE_CODE_AUTO_COMPACT_WINDOW under "env" in ${projectFile()} replaces it.`);
  });

  describe('with the variable set to a value it does not read', () => {
    const codexLine = 'Codex: compacts on its own schedule; set model_auto_compact_token_limit in ~/.codex/config.toml to cap it.';
    const unreadLine = (shown: string, place: string) =>
      `Claude Code: CLAUDE_CODE_AUTO_COMPACT_WINDOW is set to ${shown} ${place}. SpecWeave reads only plain sizes there, such as 400000, 400k or 1m, so it cannot say which window is in force. Run /autocompact in Claude Code to see it.`;
    const layouts: Array<[string, () => void]> = [
      ['a saved auto under a local window (review round 5)', () => {
        write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 'auto' } } });
        write(localFile(), { autoCompactWindow: 400000 });
      }],
      ['a saved 1M under a project window', () => {
        write(userFile(), { modelSettings: { [opus]: { autoCompactWindow: 1000000 } } });
        write(projectFile(), { autoCompactWindow: 400000 });
      }],
      ['a project window with a local value for one model (review round 6)', () => {
        write(projectFile(), { autoCompactWindow: 400000 });
        write(localFile(), { modelSettings: { [opus]: { autoCompactWindow: 750000 } } });
      }],
      ['nothing in any file', () => {}],
    ];

    // Whatever the files hold, status says the one thing it knows and nothing else:
    // no window, no fallback, no per-model line, no command.
    it.each(layouts)('prints only that line and the Codex line: %s', (_name, arrange) => {
      arrange();
      // The listed forms, then text built from the characters such values are made of.
      let seed = 1601;
      const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
      const alphabet = '0123456789.,_ +-ekmKMx';
      const generated = Array.from({ length: 300 }, () => Array.from({ length: 1 + Math.floor(next() * 8) }, () => alphabet[Math.floor(next() * alphabet.length)]).join(''));
      const values = [...UNREAD_FORMS, ...generated].filter((v) => parseEnvWindow(v) === 'unreadable');
      expect(values.length).toBeGreaterThan(200);
      for (const value of values) {
        expect(status({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: value }), value).toEqual([unreadLine(JSON.stringify(value), 'in this shell'), codexLine]);
      }
    });

    it('names the settings file when the value comes from its env block', () => {
      write(projectFile(), { autoCompactWindow: 400000, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '0.5junkm' } });
      expect(status({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '300k' })).toEqual([unreadLine('"0.5junkm"', `under "env" in ${projectFile()}`), codexLine]);
      write(projectFile(), { autoCompactWindow: 400000, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: null } });
      expect(status()[0]).toBe(unreadLine('null', `under "env" in ${projectFile()}`));
    });

    it('reports a write without saying it is in force or how to make it so', async () => {
      write(projectFile(), { autoCompactWindow: 400000 });
      expect(await autocompactCommand('on', { home, cwd: proj, at: '1m', env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '250 000' } })).toBe(0);
      expect(said()).toBe(`Wrote 1M to ${userFile()}.\nWhether it is in force is not known here: see below.\n${unreadLine('"250 000"', 'in this shell')}\n${codexLine}\n`);
    });
  });

  it('names the source and the Codex cap', () => {
    write(userFile(), { autoCompactWindow: 400000 });
    write(path.join(home, '.codex', 'config.toml'), 'model = "gpt"\nmodel_auto_compact_token_limit = 250000\n[profiles.x]\n');
    const lines = status();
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
