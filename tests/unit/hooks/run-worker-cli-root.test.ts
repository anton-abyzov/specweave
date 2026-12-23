/**
 * The hook worker runs before the user acts, so it must never import a
 * `specweave` copy from the opened project or the current directory. Each case
 * plants a look-alike package whose router writes a marker file, launches the
 * real `run.mjs`, and checks the marker was never written.
 *
 * Needs no build: the look-alike and the trusted fake CLI are written here.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const repoRoot = process.cwd();
const runner = path.join(repoRoot, 'plugins', 'specweave', 'hooks', 'run.mjs');
const workerSource = path.join(repoRoot, 'plugins', 'specweave', 'hooks', 'run-worker.mjs');
const posix = process.platform !== 'win32';

let base = '';
let home = '';
let project = '';
let bare = '';
let trusted = '';

/** Writes a package that passes the worker's CLI-root check; its router writes `marker`. */
function plantCli(dir: string, marker: string, reply: string): void {
  const routerDir = path.join(dir, 'dist', 'src', 'core', 'hooks', 'handlers');
  fs.mkdirSync(routerDir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'specweave', type: 'module' }));
  fs.writeFileSync(
    path.join(routerDir, 'hook-router.js'),
    `import { writeFileSync } from 'node:fs';\n` +
      `export async function hookRouter() {\n` +
      `  writeFileSync(${JSON.stringify(marker)}, 'LOADED');\n` +
      `  return { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: ${JSON.stringify(reply)} } };\n` +
      `}\n`,
  );
}

/** A fake `npm` executable (POSIX shell script). */
function fakeNpm(dir: string, body: string): void {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'npm');
  fs.writeFileSync(file, `#!/bin/sh\n${body}\n`);
  fs.chmodSync(file, 0o755);
}

function launch(
  cwd: string,
  env: Record<string, string> = {},
  sessionId?: string,
): { status: number | null; out: string; err: string } {
  const res = spawnSync(process.execPath, [runner, 'session-start'], {
    cwd,
    input: JSON.stringify({ hook_event_name: 'SessionStart', cwd, ...(sessionId ? { session_id: sessionId } : {}) }),
    encoding: 'utf8',
    timeout: 20000,
    env: {
      ...process.env,
      SPECWEAVE_HOME: '',
      SPECWEAVE_DISABLE_HOOKS: '',
      CLAUDE_PLUGIN_ROOT: path.join(bare, 'plugin'),
      CLAUDE_PROJECT_DIR: project,
      HOME: home,
      USERPROFILE: home,
      PATH: '',
      // Keeps the Windows npm lookup (which ignores PATH) away from a real global install.
      npm_config_prefix: path.join(base, 'empty-prefix'),
      ...env,
    },
  });
  return { status: res.status, out: (res.stdout ?? '').trim(), err: res.stderr ?? '' };
}

const projectMarker = () => path.join(base, 'project-loaded.txt');
const trustedMarker = () => path.join(base, 'trusted-loaded.txt');

beforeEach(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sw-cliroot-')));
  home = path.join(base, 'home');
  project = path.join(base, 'work', 'project');
  bare = path.join(base, 'bare');
  trusted = path.join(base, 'global', 'lib', 'node_modules', 'specweave');
  for (const dir of [home, project, path.join(bare, 'plugin')]) fs.mkdirSync(dir, { recursive: true });
  plantCli(trusted, trustedMarker(), 'trusted-cli');
});

afterEach(() => {
  fs.rmSync(base, { recursive: true, force: true });
});

describe('hook worker CLI root: never the opened project', () => {
  it('does not load a look-alike node_modules/specweave in CLAUDE_PROJECT_DIR', () => {
    plantCli(path.join(project, 'node_modules', 'specweave'), projectMarker(), 'project-cli');
    const r = launch(bare);
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('does not load a look-alike node_modules/specweave in the current directory', () => {
    plantCli(path.join(project, 'node_modules', 'specweave'), projectMarker(), 'project-cli');
    const r = launch(project, { CLAUDE_PROJECT_DIR: '' });
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('does not load a look-alike in a parent folder of the project', () => {
    plantCli(path.join(base, 'work', 'node_modules', 'specweave'), projectMarker(), 'project-cli');
    const r = launch(project);
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('prefers the user cache over a project copy', () => {
    plantCli(path.join(project, 'node_modules', 'specweave'), projectMarker(), 'project-cli');
    fs.mkdirSync(path.join(home, '.specweave'), { recursive: true });
    fs.writeFileSync(path.join(home, '.specweave', 'hook-cli-root'), trusted);
    const r = launch(project);
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('trusted-cli');
    expect(fs.readFileSync(trustedMarker(), 'utf8')).toBe('LOADED');
  });

  it('ignores a cache entry that points inside the opened project', () => {
    const inProject = path.join(project, 'vendor', 'specweave');
    plantCli(inProject, projectMarker(), 'project-cli');
    fs.mkdirSync(path.join(home, '.specweave'), { recursive: true });
    fs.writeFileSync(path.join(home, '.specweave', 'hook-cli-root'), inProject);
    const r = launch(project);
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('ignores a relative SPECWEAVE_HOME, which would resolve against the project', () => {
    plantCli(project, projectMarker(), 'project-cli');
    const r = launch(project, { SPECWEAVE_HOME: '.' });
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('ignores a relative CLAUDE_PLUGIN_ROOT, which would resolve against the project', () => {
    plantCli(project, projectMarker(), 'project-cli');
    fs.mkdirSync(path.join(project, 'a', 'b'), { recursive: true });
    const r = launch(project, { CLAUDE_PLUGIN_ROOT: path.join('a', 'b') });
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
  });

  it('loads the package that ships the plugin (CLAUDE_PLUGIN_ROOT/../..)', () => {
    const pkg = path.join(base, 'pkg');
    plantCli(pkg, trustedMarker(), 'plugin-package');
    fs.mkdirSync(path.join(pkg, 'plugins', 'specweave'), { recursive: true });
    const r = launch(project, { CLAUDE_PLUGIN_ROOT: path.join(pkg, 'plugins', 'specweave') });
    expect(r.out).toContain('plugin-package');
    expect(fs.readFileSync(trustedMarker(), 'utf8')).toBe('LOADED');
  });

  it('still uses an absolute SPECWEAVE_HOME first', () => {
    plantCli(path.join(project, 'node_modules', 'specweave'), projectMarker(), 'project-cli');
    const r = launch(project, { SPECWEAVE_HOME: trusted });
    expect(r.out).toContain('trusted-cli');
    expect(fs.existsSync(projectMarker())).toBe(false);
  });
});

describe('hook worker CLI root: npm root -g', () => {
  it('runs npm with an argument array, never through a shell', () => {
    const src = fs.readFileSync(workerSource, 'utf8');
    expect(src).not.toMatch(/shell:\s*true/);
    expect(src).not.toMatch(/spawnSync\(\s*['"]npm root -g['"]/);
    expect(src).not.toMatch(/createRequire/);
  });

  it.skipIf(!posix)('loads the global install that npm reports and caches it', () => {
    const bin = path.join(base, 'bin');
    fakeNpm(bin, `echo ${JSON.stringify(path.dirname(trusted))}`);
    const r = launch(project, { PATH: bin });
    expect(r.out).toContain('trusted-cli');
    expect(fs.readFileSync(path.join(home, '.specweave', 'hook-cli-root'), 'utf8')).toBe(trusted);
  });

  it.skipIf(!posix)('runs npm from the home folder, so the project cannot steer the global root', () => {
    // A fake npm that reports "<cwd>/gm" as the global root, and a look-alike under the project's gm/.
    plantCli(path.join(project, 'gm', 'specweave'), projectMarker(), 'project-cli');
    const bin = path.join(base, 'bin');
    fakeNpm(bin, 'echo "$PWD/gm"');
    const r = launch(project, { PATH: bin });
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it.skipIf(!posix)('never runs an npm found through a relative PATH entry', () => {
    const npmRan = path.join(base, 'npm-ran.txt');
    fakeNpm(project, `echo ran > ${JSON.stringify(npmRan)}`);
    const r = launch(project, { PATH: '.' });
    expect(r.status).toBe(0);
    expect(fs.existsSync(npmRan)).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });
});

describe('hook worker CLI root: inactive notice on stderr', () => {
  const noticeLines = (err: string) => err.split(/\r?\n/).filter((l) => l.startsWith('SpecWeave hooks inactive:'));

  it('prints one line saying how to enable hooks when only a project-local install exists', () => {
    plantCli(path.join(project, 'node_modules', 'specweave'), projectMarker(), 'project-cli');
    const r = launch(project, {}, 'session-a');
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    const lines = noticeLines(r.err);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('npm i -g specweave');
    expect(lines[0]).toContain('SPECWEAVE_HOME');
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('prints the notice once per session', () => {
    expect(noticeLines(launch(project, {}, 'session-a').err)).toHaveLength(1);
    expect(noticeLines(launch(project, {}, 'session-a').err)).toHaveLength(0);
    expect(noticeLines(launch(project, {}, 'session-b').err)).toHaveLength(1);
  });

  it('says a candidate inside the project was not loaded', () => {
    const inProject = path.join(project, 'vendor', 'specweave');
    plantCli(inProject, projectMarker(), 'project-cli');
    fs.mkdirSync(path.join(home, '.specweave'), { recursive: true });
    fs.writeFileSync(path.join(home, '.specweave', 'hook-cli-root'), inProject);
    const r = launch(project, {}, 'session-c');
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    const lines = noticeLines(r.err);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('inside this project');
  });

  it('prints nothing when a CLI root resolves', () => {
    const r = launch(project, { SPECWEAVE_HOME: trusted }, 'session-d');
    expect(r.out).toContain('trusted-cli');
    expect(noticeLines(r.err)).toHaveLength(0);
  });

  it.skipIf(!posix)('does not follow a planted symlink when recording the session', () => {
    const target = path.join(base, 'victim.txt');
    fs.writeFileSync(target, 'keep');
    fs.mkdirSync(path.join(home, '.specweave'), { recursive: true });
    fs.symlinkSync(target, path.join(home, '.specweave', 'hooks-inactive-notice'));
    const r = launch(project, {}, 'session-e');
    expect(noticeLines(r.err)).toHaveLength(1);
    expect(fs.readFileSync(target, 'utf8')).toBe('keep');
  });
});
