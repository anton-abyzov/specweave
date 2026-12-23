#!/usr/bin/env node
/**
 * SpecWeave hook launcher (zero-dependency, cross-platform).
 *
 * Invoked by Claude Code in exec form (no shell):
 *   node ${CLAUDE_PLUGIN_ROOT}/hooks/run.mjs <event>
 *
 * Contract:
 *   - reads the hook JSON from stdin (5 s cap), normalizes backslashes in
 *     tool_input.file_path, locates the installed `specweave` CLI, imports its
 *     built hook router and prints exactly ONE JSON object;
 *   - always exits 0; on ANY failure prints `{}` (pass) — except SessionStart,
 *     which prints an additionalContext line telling the user the CLI is missing.
 *
 * CLI root resolution order:
 *   1. $SPECWEAVE_HOME (absolute paths only)
 *   2. <plugin root>/../..  (plugin shipped inside the npm package / repo checkout)
 *   3. the per-user private cache file under ~/.specweave
 *   4. `npm root -g`, run without a shell from the home folder (result cached)
 * The CLI loads only from locations the user installed or named. The opened
 * project (CLAUDE_PROJECT_DIR, the hook input's cwd) and the current directory
 * are never searched. A cached or global root, or a plugin package, that
 * resolves inside one of them is refused (real paths compared), and so is an
 * `npm` binary found there. When no root resolves, one line
 * on stderr says the hooks are inactive and how to enable them, at most once per
 * session (the last notified session id is kept under ~/.specweave).
 *
 * Fast path: PreToolUse for a file outside `.specweave/increments/` prints `{}`
 * without loading the CLI at all (the guards only concern increment files), and
 * PreToolUse for Bash prints `{}` unless the project opted into the Jev command
 * guard with a `.specweave/state/jev-guard.enabled` marker. Edits outside
 * increments reach the required-increment guard only under a
 * `.specweave/state/require-increment.enabled` marker.
 */
import { spawnSync } from 'node:child_process';
import { accessSync, constants as fsConstants, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const EVENTS = new Set(['session-start', 'pre-tool-use', 'stop', 'pre-compact']);
const STDIN_CAP_MS = 5000;
const ROUTER_REL = path.join('dist', 'src', 'core', 'hooks', 'handlers', 'hook-router.js');
/**
 * Per-user cache path. NEVER the shared OS temp dir: run.mjs `import()`s the
 * path it reads back, so a world-writable cache is arbitrary code execution on
 * every SessionStart/Stop/PreCompact of every session on the machine.
 */
const CACHE_DIR = safeHomeDir() ? path.join(safeHomeDir(), '.specweave') : null;
const CACHE_FILE = CACHE_DIR ? path.join(CACHE_DIR, 'hook-cli-root') : null;
const NOTICE_FILE = CACHE_DIR ? path.join(CACHE_DIR, 'hooks-inactive-notice') : null;
/** run.mjs forwards worker stderr lines that start with this prefix, and nothing else. */
const INACTIVE_NOTICE_PREFIX = 'SpecWeave hooks inactive:';

function safeHomeDir() {
  try {
    const home = homedir();
    return home && path.isAbsolute(home) ? home : null;
  } catch {
    return null;
  }
}

/** True only for a regular file (not a symlink) owned by the current user. */
function isPrivateOwnedFile(file) {
  try {
    const st = lstatSync(file);
    if (!st.isFile()) return false;
    const uid = typeof process.getuid === 'function' ? process.getuid() : null;
    return uid === null || st.uid === uid;
  } catch {
    return false;
  }
}

const event = process.argv[2] ?? '';

/** Opt-in marker for the Jev Bash guard, searched upward from cwd / project dir. */
const JEV_GUARD_MARKER = path.join('.specweave', 'state', 'jev-guard.enabled');
/** Opt-in marker for required increments (`specweave require-increment`): ordinary edits reach the guard. */
const REQUIRE_INCREMENT_MARKER = path.join('.specweave', 'state', 'require-increment.enabled');
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const JEV_GUARD_MAX_DEPTH = 8;

function hasJevGuardMarker(input) {
  return hasMarker(input, JEV_GUARD_MARKER);
}

// Main checkout of the linked Git worktree containing `dir`, or null. Keep in
// step with src/utils/main-checkout.ts (a parity test compares them): the
// SpecWithCode worktrees live outside the project, so markers are searched from
// the main checkout too. Sync reads only, no Git process.
const WORKTREE_GITDIR = /^gitdir:\s*(.*?)[\\/]\.git[\\/]worktrees[\\/][^\\/]+[\\/]?\s*$/;
function mainCheckoutOf(dir) {
  let current;
  try { current = path.resolve(dir); } catch { return null; }
  for (let depth = 0; depth < 100; depth++) {
    const dotGit = path.join(current, '.git');
    try {
      const stat = statSync(dotGit, { throwIfNoEntry: false });
      if (stat) {
        if (!stat.isFile()) return null;
        const first = readFileSync(dotGit, 'utf8').split(/\r?\n/, 1)[0] ?? '';
        const match = WORKTREE_GITDIR.exec(first.trim());
        return match && match[1] ? path.resolve(current, match[1]) : null;
      }
    } catch { return null; }
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
  return null;
}

function hasMarker(input, marker) {
  const first = [typeof input.cwd === 'string' ? input.cwd : process.cwd(), process.env.CLAUDE_PROJECT_DIR].filter(Boolean);
  const starts = [...first, ...first.map(mainCheckoutOf)];
  for (const start of starts) {
    if (!start) continue;
    let current;
    try {
      current = path.resolve(start);
    } catch {
      continue;
    }
    for (let depth = 0; depth < JEV_GUARD_MAX_DEPTH; depth++) {
      try {
        if (existsSync(path.join(current, marker))) return true;
      } catch {
        break;
      }
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  return false;
}

function inactiveOutput() {
  if (event === 'session-start') {
    return {
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext:
          'SpecWeave hooks inactive: specweave CLI not found (npm i -g specweave)',
      },
    };
  }
  return {};
}

let printed = false;
function emit(obj) {
  if (printed) return;
  printed = true;
  let text = '{}';
  try {
    text = JSON.stringify(obj && typeof obj === 'object' ? obj : {});
  } catch {
    text = '{}';
  }
  process.stdout.write(text + '\n', () => process.exit(0));
}

function readStdin() {
  return new Promise((resolve) => {
    const chunks = [];
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    };
    const timer = setTimeout(finish, STDIN_CAP_MS);
    if (timer.unref) timer.unref();
    try {
      process.stdin.on('data', (c) => chunks.push(c));
      process.stdin.on('end', finish);
      process.stdin.on('error', finish);
      process.stdin.on('close', finish);
      if (process.stdin.readableEnded) finish();
    } catch {
      finish();
    }
  });
}

/** Returns { raw, skip, cwd } — `skip` when the event cannot possibly need the CLI; `cwd` from the hook input. */
function normalizeInput(raw) {
  try {
    const input = JSON.parse(raw);
    if (input && typeof input === 'object') {
      const ti = input.tool_input;
      let filePath = '';
      if (ti && typeof ti === 'object' && typeof ti.file_path === 'string') {
        ti.file_path = ti.file_path.replace(/\\/g, '/');
        filePath = ti.file_path;
      }
      if (typeof input.cwd === 'string') input.cwd = input.cwd.replace(/\\/g, '/');
      const tool = typeof input.tool_name === 'string' ? input.tool_name : '';
      const skip =
        event === 'pre-tool-use' &&
        (tool === 'Bash'
          ? !hasJevGuardMarker(input)
          : !filePath.includes('.specweave/increments/') &&
            !(EDIT_TOOLS.has(tool) && hasMarker(input, REQUIRE_INCREMENT_MARKER)));
      const cwd = typeof input.cwd === 'string' ? input.cwd : null;
      return { raw: JSON.stringify(input), skip, cwd };
    }
  } catch {
    // fall through — the router tolerates a non-JSON payload
  }
  return { raw, skip: false, cwd: null };
}

function isCliRoot(dir) {
  if (!dir) return false;
  try {
    const pkg = path.join(dir, 'package.json');
    if (!existsSync(pkg) || !existsSync(path.join(dir, ROUTER_REL))) return false;
    return JSON.parse(readFileSync(pkg, 'utf8')).name === 'specweave';
  } catch {
    return false;
  }
}

function absoluteOrNull(value) {
  return typeof value === 'string' && value && path.isAbsolute(value) ? path.resolve(value) : null;
}

function pluginRoot() {
  return absoluteOrNull(process.env.CLAUDE_PLUGIN_ROOT) ?? path.dirname(path.dirname(fileURLToPath(import.meta.url)));
}

function realOrResolved(dir) {
  try {
    return realpathSync(dir);
  } catch {
    return path.resolve(dir);
  }
}

/**
 * True when `child` is `parent` or below it. Only a first segment that is
 * exactly `..` leaves `parent`; a folder named `..vendor` is inside. Either
 * separator counts, so on POSIX a name like `..\x` is treated as outside.
 */
function isWithin(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (rel !== '..' && !/^\.\.[\\/]/.test(rel) && !path.isAbsolute(rel));
}

/** The hook input's cwd (stdin JSON), set by main() before any lookup. */
let inputCwd = null;

/**
 * True when `dir` is the opened project (CLAUDE_PROJECT_DIR or the hook
 * input's cwd), the current directory, or inside one of them, comparing real
 * paths. A project that is the home folder (or above it) is not counted, so
 * opening Claude Code in `~` keeps a global install under `~/.nvm` working.
 */
function isInsideWorkspace(dir) {
  const target = realOrResolved(dir);
  const home = safeHomeDir() ? realOrResolved(safeHomeDir()) : null;
  const roots = [process.env.CLAUDE_PROJECT_DIR, inputCwd, process.cwd()]
    .map(absoluteOrNull)
    .filter(Boolean)
    .map(realOrResolved)
    .filter((root) => !(home && isWithin(root, home)));
  return roots.some((root) => isWithin(root, target));
}

/** Set when a CLI was found but not loaded because it sits inside the opened project. */
let refusedInsideWorkspace = false;

/** A cached or discovered root: absolute, a CLI, and outside the opened project. */
function trustedRoot(dir) {
  const abs = absoluteOrNull(dir);
  if (!abs || !isCliRoot(abs)) return null;
  if (isInsideWorkspace(abs) || isInsideWorkspace(path.join(abs, ROUTER_REL))) {
    refusedInsideWorkspace = true;
    return null;
  }
  return abs;
}

function fromCache() {
  if (!CACHE_FILE || !isPrivateOwnedFile(CACHE_FILE)) return null;
  try {
    return trustedRoot(readFileSync(CACHE_FILE, 'utf8').trim());
  } catch {
    return null;
  }
}

function writeCache(dir) {
  if (!CACHE_DIR || !CACHE_FILE) return;
  try {
    mkdirSync(CACHE_DIR, { recursive: true, mode: 0o700 });
    // Drop whatever is there (possibly a planted symlink) before writing.
    rmSync(CACHE_FILE, { force: true });
    writeFileSync(CACHE_FILE, dir, { flag: 'wx', mode: 0o600 });
  } catch {
    // cache is best-effort
  }
}

/** Environment keys that would move `npm root -g` or load extra code into npm. */
const NPM_ENV_DROP = new Set(['npm_config_prefix', 'npm_config_userconfig', 'npm_config_globalconfig', 'prefix', 'node_path', 'node_options']);

/**
 * The environment for `npm root -g`: the inherited one without prefix and
 * config overrides (any letter case), with PATH replaced by `pathValue`, and
 * npm's update check off so the hook stays offline.
 */
function npmEnv(pathValue) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    const lower = key.toLowerCase();
    if (NPM_ENV_DROP.has(lower) || lower === 'path') continue;
    env[key] = value;
  }
  env.PATH = pathValue;
  env.npm_config_update_notifier = 'false';
  return env;
}

function isExecutableFile(file) {
  try {
    if (!statSync(file).isFile()) return false;
    accessSync(file, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** Absolute PATH entries whose real path lies outside the opened project. */
function pathOutsideWorkspace() {
  return (process.env.PATH || '')
    .split(path.delimiter)
    .filter((p) => p && path.isAbsolute(p) && !isInsideWorkspace(p));
}

/**
 * The real path of the `npm` to run: the one beside this Node first, then the
 * first one on the filtered PATH. A binary whose folder or real path lies
 * inside the opened project is skipped.
 */
function npmBinary(dirs) {
  for (const dir of dirs) {
    const bin = path.join(dir, 'npm');
    if (!isExecutableFile(bin)) continue;
    const real = realOrResolved(bin);
    if (isInsideWorkspace(dir) || isInsideWorkspace(real)) continue;
    return real;
  }
  return null;
}

/**
 * `npm root -g` as an argument array, never through a shell. It runs from the
 * home folder so a project `.npmrc` cannot move the global root, with npm
 * prefix and config overrides removed from the environment, so only the
 * user's own npm configuration decides the prefix. The npm that ships next to
 * this Node binary is preferred; otherwise the first `npm` on PATH, skipping
 * relative entries and anything inside the opened project. npm's own
 * `#!/usr/bin/env node` line finds this Node first on the PATH it is given.
 * On Windows `npm` is a `.cmd` file, which Node will not start without a
 * shell, so the npm that ships next to this Node binary is run directly.
 */
function npmRootGlobal() {
  const home = safeHomeDir();
  if (!home || isInsideWorkspace(home)) return null;
  const nodeDir = path.dirname(process.execPath);
  if (isInsideWorkspace(nodeDir)) return null;
  const outside = pathOutsideWorkspace();
  const opts = { cwd: home, encoding: 'utf8', timeout: 4000, windowsHide: true, shell: false, env: npmEnv([nodeDir, ...outside].join(path.delimiter)) };
  if (process.platform === 'win32') {
    const npmCli = path.join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js');
    if (!existsSync(npmCli) || isInsideWorkspace(npmCli)) return null;
    return spawnSync(process.execPath, [npmCli, 'root', '-g'], opts);
  }
  const bin = npmBinary([nodeDir, ...outside]);
  if (!bin) return null;
  return spawnSync(bin, ['root', '-g'], opts);
}

function fromNpmGlobal() {
  try {
    const res = npmRootGlobal();
    const root = ((res && res.stdout) || '').trim().split(/\r?\n/).pop();
    if (!root) return null;
    const dir = trustedRoot(path.join(root, 'specweave'));
    if (!dir) return null;
    writeCache(dir);
    return dir;
  } catch {
    return null;
  }
}

/**
 * The package that ships the plugin. Refused when it sits inside the opened
 * project while this launcher does not (a CLAUDE_PLUGIN_ROOT pointing into the
 * project); a checkout of SpecWeave opened as the project still loads itself.
 */
function fromPluginPackage() {
  const dir = path.resolve(pluginRoot(), '..', '..');
  if (isInsideWorkspace(dir) && !isInsideWorkspace(fileURLToPath(import.meta.url))) {
    if (isCliRoot(dir)) refusedInsideWorkspace = true;
    return null;
  }
  return dir;
}

function resolveCliRoot() {
  const candidates = [
    () => absoluteOrNull(process.env.SPECWEAVE_HOME),
    fromPluginPackage,
    fromCache,
    fromNpmGlobal,
  ];
  for (const candidate of candidates) {
    try {
      const dir = candidate();
      if (isCliRoot(dir)) return dir;
    } catch {
      // try the next strategy
    }
  }
  return null;
}

function inactiveNoticeText() {
  const reason = refusedInsideWorkspace
    ? 'a specweave CLI inside this project is not loaded.'
    : 'no specweave CLI found outside this project.';
  return `${INACTIVE_NOTICE_PREFIX} ${reason} Install it globally (npm i -g specweave) or set SPECWEAVE_HOME to an absolute path.`;
}

/**
 * Prints the inactive notice to stderr once per session. The last notified
 * session id lives in ~/.specweave/hooks-inactive-notice; without a usable
 * session id the line is printed every time. Never throws.
 */
function noticeInactive(sessionId) {
  try {
    const session = /^[A-Za-z0-9._-]{1,128}$/.test(sessionId) ? sessionId : '';
    if (session && NOTICE_FILE && isPrivateOwnedFile(NOTICE_FILE)) {
      if (readFileSync(NOTICE_FILE, 'utf8').trim() === session) return;
    }
    // Synchronous, so the line is out before emit() exits the process.
    writeSync(2, inactiveNoticeText() + '\n');
    if (session && CACHE_DIR && NOTICE_FILE) {
      mkdirSync(CACHE_DIR, { recursive: true, mode: 0o700 });
      rmSync(NOTICE_FILE, { force: true });
      writeFileSync(NOTICE_FILE, session, { flag: 'wx', mode: 0o600 });
    }
  } catch {
    // the notice is best-effort
  }
}

function sessionIdOf(raw) {
  try {
    const input = JSON.parse(raw);
    return input && typeof input.session_id === 'string' ? input.session_id : '';
  } catch {
    return '';
  }
}

async function main() {
  if (!EVENTS.has(event)) {
    await readStdin();
    return emit({});
  }
  const { raw, skip, cwd } = normalizeInput(await readStdin());
  if (skip) return emit({});
  inputCwd = cwd;
  const cliRoot = resolveCliRoot();
  if (!cliRoot) {
    noticeInactive(sessionIdOf(raw));
    return emit(inactiveOutput());
  }
  try {
    const mod = await import(pathToFileURL(path.join(cliRoot, ROUTER_REL)).href);
    const result = await mod.hookRouter(event, raw);
    return emit(result);
  } catch {
    return emit(inactiveOutput());
  }
}

process.on('uncaughtException', () => emit(inactiveOutput()));
process.on('unhandledRejection', () => emit(inactiveOutput()));
main().catch(() => emit(inactiveOutput()));
