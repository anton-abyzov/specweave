/**
 * The hook worker runs before the user acts, so it must never import a
 * `specweave` copy from the opened project or the current directory. Each case
 * plants a look-alike package whose router writes a marker file, launches the
 * real `run.mjs`, and checks the marker was never written.
 *
 * Needs no build: the look-alike and the trusted fake CLI are written here.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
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
  inputCwd: string = cwd,
  node: string = process.execPath,
): { status: number | null; out: string; err: string } {
  const res = spawnSync(node, [runner, 'session-start'], {
    cwd,
    input: JSON.stringify({ hook_event_name: 'SessionStart', cwd: inputCwd, ...(sessionId ? { session_id: sessionId } : {}) }),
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
      ...env,
    },
  });
  return { status: res.status, out: (res.stdout ?? '').trim(), err: res.stderr ?? '' };
}

/** `npm root -g` for the prefix `<base>/global`. */
const globalRoot = () => (posix ? path.join(base, 'global', 'lib', 'node_modules') : path.join(base, 'global', 'node_modules'));
function setUserPrefix(prefix: string): void {
  fs.writeFileSync(path.join(home, '.npmrc'), `prefix=${prefix}\n`);
}
function cacheRoot(dir: string): void {
  fs.mkdirSync(path.join(home, '.specweave'), { recursive: true });
  fs.writeFileSync(path.join(home, '.specweave', 'hook-cli-root'), dir);
}

const projectMarker = () => path.join(base, 'project-loaded.txt');
const trustedMarker = () => path.join(base, 'trusted-loaded.txt');

beforeEach(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sw-cliroot-')));
  home = path.join(base, 'home');
  project = path.join(base, 'work', 'project');
  bare = path.join(base, 'bare');
  trusted = path.join(globalRoot(), 'specweave');
  for (const dir of [home, project, path.join(bare, 'plugin')]) fs.mkdirSync(dir, { recursive: true });
  // The worker runs the npm beside this Node and ignores npm_config_* from the
  // environment, so the user's ~/.npmrc is what keeps it off a real global install.
  setUserPrefix(path.join(base, 'empty-prefix'));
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

  it('ignores a cache entry under a project folder whose name starts with ".."', () => {
    const inProject = path.join(project, '..vendor', 'specweave');
    plantCli(inProject, projectMarker(), 'project-cli');
    cacheRoot(inProject);
    const r = launch(project);
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('treats the hook input cwd as the project when launched from elsewhere', () => {
    const inProject = path.join(project, 'vendor', 'specweave');
    plantCli(inProject, projectMarker(), 'project-cli');
    cacheRoot(inProject);
    const r = launch(home, { CLAUDE_PROJECT_DIR: '' }, undefined, project);
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it.skipIf(!posix)('compares real paths, so a symlinked project path counts as the project', () => {
    const inProject = path.join(project, 'vendor', 'specweave');
    plantCli(inProject, projectMarker(), 'project-cli');
    cacheRoot(inProject);
    const link = path.join(base, 'project-link');
    fs.symlinkSync(project, link);
    const r = launch(home, { CLAUDE_PROJECT_DIR: '' }, undefined, link);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('does not load a plugin package inside the project when this launcher lives outside it', () => {
    plantCli(project, projectMarker(), 'project-cli');
    fs.mkdirSync(path.join(project, 'plugins', 'specweave'), { recursive: true });
    const r = launch(project, { CLAUDE_PLUGIN_ROOT: path.join(project, 'plugins', 'specweave') });
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it.skipIf(!posix)('does not load a router that links into the project from a root outside it', () => {
    plantCli(project, projectMarker(), 'project-cli');
    const outside = path.join(base, 'linked-cli');
    fs.mkdirSync(outside, { recursive: true });
    fs.writeFileSync(path.join(outside, 'package.json'), JSON.stringify({ name: 'specweave', type: 'module' }));
    fs.symlinkSync(path.join(project, 'dist'), path.join(outside, 'dist'));
    cacheRoot(outside);
    const r = launch(project);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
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

  it('loads the global install that the npm beside Node reports and caches it', () => {
    setUserPrefix(path.join(base, 'global'));
    const r = launch(project);
    expect(r.out).toContain('trusted-cli');
    expect(fs.readFileSync(path.join(home, '.specweave', 'hook-cli-root'), 'utf8')).toBe(trusted);
  });

  it('runs npm from the home folder, so a project .npmrc cannot steer the global root', () => {
    const projectPrefix = path.join(project, 'gm');
    plantCli(path.join(posix ? path.join(projectPrefix, 'lib') : projectPrefix, 'node_modules', 'specweave'), projectMarker(), 'project-cli');
    fs.writeFileSync(path.join(project, '.npmrc'), `prefix=${projectPrefix}\n`);
    fs.writeFileSync(path.join(project, 'package.json'), '{}');
    const r = launch(project);
    expect(r.status).toBe(0);
    expect(fs.existsSync(projectMarker())).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('ignores npm prefix settings in the environment', () => {
    // A prefix outside the project that holds a look-alike: only the user's ~/.npmrc may name the prefix.
    const steered = path.join(base, 'steered');
    const steeredMarker = path.join(base, 'steered-loaded.txt');
    plantCli(path.join(posix ? path.join(steered, 'lib') : steered, 'node_modules', 'specweave'), steeredMarker, 'steered-cli');
    for (const key of ['npm_config_prefix', 'NPM_CONFIG_PREFIX', 'PREFIX']) {
      const r = launch(project, { PATH: path.dirname(process.execPath), [key]: steered });
      expect(fs.existsSync(steeredMarker), key).toBe(false);
      expect(r.out, key).toContain('SpecWeave hooks inactive');
    }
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

/**
 * A Node binary with no npm beside it, so the worker falls back to PATH. It is
 * a hard link (or a copy) of this Node in a temp folder, made once.
 */
let loneNodeDir = '';
let loneNode = '';
function makeLoneNode(): string {
  loneNodeDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sw-lonenode-')));
  const target = path.join(loneNodeDir, 'node');
  try {
    fs.linkSync(process.execPath, target);
  } catch {
    fs.copyFileSync(process.execPath, target);
    fs.chmodSync(target, 0o755);
  }
  return target;
}

describe.skipIf(!posix)('hook worker CLI root: npm from PATH when none sits beside Node', () => {
  beforeAll(() => {
    loneNode = makeLoneNode();
  });
  afterAll(() => {
    if (loneNodeDir) fs.rmSync(loneNodeDir, { recursive: true, force: true });
  });

  it('uses an npm from an absolute PATH entry outside the project', () => {
    const bin = path.join(base, 'bin');
    fakeNpm(bin, `echo ${JSON.stringify(globalRoot())}`);
    const r = launch(project, { PATH: bin }, undefined, project, loneNode);
    expect(r.out).toContain('trusted-cli');
  });

  it('never runs an npm from an absolute PATH entry inside the project', () => {
    const npmRan = path.join(base, 'npm-ran.txt');
    const projectBin = path.join(project, 'node_modules', '.bin');
    fakeNpm(projectBin, `echo ran > ${JSON.stringify(npmRan)}`);
    const r = launch(project, { PATH: projectBin }, undefined, project, loneNode);
    expect(r.status).toBe(0);
    expect(fs.existsSync(npmRan)).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('never runs an npm reached through a PATH folder that links into the project', () => {
    const npmRan = path.join(base, 'npm-ran.txt');
    const projectBin = path.join(project, 'node_modules', '.bin');
    fakeNpm(projectBin, `echo ran > ${JSON.stringify(npmRan)}`);
    const linkDir = path.join(base, 'linkbin');
    fs.symlinkSync(projectBin, linkDir);
    const r = launch(project, { PATH: linkDir }, undefined, project, loneNode);
    expect(fs.existsSync(npmRan)).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('never runs an npm that is a link to a file inside the project', () => {
    const npmRan = path.join(base, 'npm-ran.txt');
    const projectBin = path.join(project, 'node_modules', '.bin');
    fakeNpm(projectBin, `echo ran > ${JSON.stringify(npmRan)}`);
    const bin = path.join(base, 'bin');
    fs.mkdirSync(bin, { recursive: true });
    fs.symlinkSync(path.join(projectBin, 'npm'), path.join(bin, 'npm'));
    const r = launch(project, { PATH: bin }, undefined, project, loneNode);
    expect(fs.existsSync(npmRan)).toBe(false);
    expect(r.out).toContain('SpecWeave hooks inactive');
  });

  it('gives npm a PATH without project folders and an environment without npm or Node overrides', () => {
    const seen = path.join(base, 'npm-env.txt');
    const projectBin = path.join(project, 'node_modules', '.bin');
    fs.mkdirSync(projectBin, { recursive: true });
    const bin = path.join(base, 'bin');
    fakeNpm(
      bin,
      `printf '%s\\n' "PATH=$PATH" "PWD=$PWD" "PREFIX=$npm_config_prefix" "USERCONFIG=$npm_config_userconfig" ` +
        `"GLOBALCONFIG=$npm_config_globalconfig" "NODE_PATH=$NODE_PATH" "NODE_OPTIONS=$NODE_OPTIONS" > ${JSON.stringify(seen)}`,
    );
    launch(project, {
      PATH: [projectBin, bin].join(path.delimiter),
      npm_config_prefix: path.join(base, 'p'),
      npm_config_userconfig: path.join(base, 'u'),
      npm_config_globalconfig: path.join(base, 'g'),
      NODE_PATH: path.join(base, 'np'),
      NODE_OPTIONS: '--no-warnings',
    }, undefined, project, loneNode);
    const lines = fs.readFileSync(seen, 'utf8').trim().split('\n');
    const pathLine = lines.find((l) => l.startsWith('PATH='))!.slice(5).split(path.delimiter);
    expect(pathLine).not.toContain(projectBin);
    expect(pathLine[0]).toBe(loneNodeDir);
    expect(lines).toContain(`PWD=${home}`);
    for (const key of ['PREFIX', 'USERCONFIG', 'GLOBALCONFIG', 'NODE_PATH', 'NODE_OPTIONS']) expect(lines).toContain(`${key}=`);
  });
});

describe('hook supervisor: helper processes', () => {
  it('stops the worker on Windows with the system taskkill, never a bare name', () => {
    const src = fs.readFileSync(runner, 'utf8');
    expect(src).not.toMatch(/spawnSync\(\s*['"]taskkill/);
    expect(src).toMatch(/System32/);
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
