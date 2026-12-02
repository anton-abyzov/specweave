/**
 * Claude Code auto-compact window: where a session summarizes itself.
 *
 * Until compaction runs, every turn resends the whole conversation. Most of it
 * is a cache read, which is cheaper but still counts toward plan usage. On
 * 1M-context models Claude Code before 2.1.334 waits until about 967K tokens,
 * so late turns each carry close to a million. From 2.1.334 its own default is
 * near 400K on most current 1M models, as that rolls out. A window set here
 * holds on every version. Claude Code compacts at the smaller of the setting
 * and the model's window, so 400K changes nothing on 200K models.
 *
 * Claude Code reads `autoCompactWindow` (100000 to 1000000) from each settings
 * file, user < project < local, and `modelSettings.<model>.autoCompactWindow`
 * (where `/autocompact` saves). A file that sets the top-level key replaces the
 * per-model values of the files below it, so `/autocompact 1m` alone does not
 * lift a project's window; CLAUDE_CODE_AUTO_COMPACT_WINDOW wins over all of them.
 */

import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export const DEFAULT_AUTO_COMPACT_WINDOW = 400_000;
export const MIN_AUTO_COMPACT_WINDOW = 100_000;
export const MAX_AUTO_COMPACT_WINDOW = 1_000_000;
const ENV_KEY = 'CLAUDE_CODE_AUTO_COMPACT_WINDOW';

type Settings = Record<string, unknown> & {
  autoCompactWindow?: unknown;
  modelSettings?: Record<string, { autoCompactWindow?: unknown } | undefined>;
};

/** `400k`, `400000`, `1M` → tokens; undefined when outside 100K..1M or unreadable. */
export function parseWindow(value: string): number | undefined {
  const m = value.trim().toLowerCase().replace(/[,_]/g, '').match(/^(\d+(?:\.\d+)?)(k|m)?$/);
  if (!m) return undefined;
  const n = Math.round(Number(m[1]) * (m[2] === 'm' ? 1_000_000 : m[2] === 'k' ? 1000 : 1));
  return n >= MIN_AUTO_COMPACT_WINDOW && n <= MAX_AUTO_COMPACT_WINDOW ? n : undefined;
}

/**
 * CLAUDE_CODE_AUTO_COMPACT_WINDOW as Claude Code 2.1.333 reads it: `200k`,
 * `0.5m`, `250_000` and `7e5` are sizes; a bare number is tokens (`200` is 200
 * tokens, unlike `/autocompact 200`); trailing junk drops the suffix (`200kb`
 * is 200 tokens). Zero, a negative or a non-number is ignored; below the
 * minimum counts as 100K; above 1M is capped at the model's window.
 */
export function parseEnvWindow(value: string): number | undefined {
  const text = value.trim().toLowerCase().replace(/[,_]/g, '');
  const m = text.match(/^(\d+(?:\.\d+)?)(k|m)$/);
  const n = m ? Number(m[1]) * (m[2] === 'm' ? 1_000_000 : 1000) : Number.parseFloat(text);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.min(Math.max(Math.round(n), MIN_AUTO_COMPACT_WINDOW), MAX_AUTO_COMPACT_WINDOW);
}


function readSettingsFile(file: string): Settings | undefined {
  if (!fs.existsSync(file)) return {};
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v as Settings : undefined;
  } catch {
    return undefined; // unreadable: leave it alone
  }
}

function writeSettingsFile(file: string, data: Settings): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

function validWindow(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isInteger(v) && v >= MIN_AUTO_COMPACT_WINDOW && v <= MAX_AUTO_COMPACT_WINDOW ? v : undefined;
}

export interface SettingsLayer { name: 'user' | 'project' | 'local'; file: string }

/** Claude Code's settings files, lowest precedence first. */
export function settingsLayers(home: string, projectRoot: string): SettingsLayer[] {
  return [
    { name: 'user', file: path.join(home, '.claude', 'settings.json') },
    { name: 'project', file: path.join(projectRoot, '.claude', 'settings.json') },
    { name: 'local', file: path.join(projectRoot, '.claude', 'settings.local.json') },
  ];
}

type LayerName = SettingsLayer['name'];

/** A window set for one model under `modelSettings` in one settings file. */
export interface ModelWindow { model: string; window: number | 'auto'; layer: LayerName }

export interface EffectiveWindow {
  /** Tokens, or undefined when Claude Code picks its own window ("auto"). */
  window?: number;
  /** Where it comes from: a layer name, the env var, or 'auto'. */
  source: LayerName | 'env' | 'auto';
  /** With source 'env': the settings file whose `env` block sets the variable, or the shell. */
  envFrom?: LayerName | 'shell';
  /** Per-model values in force (they replace `window` for that model). */
  byModel: Record<string, ModelWindow>;
  /** Per-model values that are set somewhere but not in force. */
  notInForce: ModelWindow[];
}

/**
 * What Claude Code would use, following its own merge of settings files
 * (checked against Claude Code 2.1.333, see the auto-compact guide). A file's
 * top-level window takes the per-model values of the files below it out of
 * force; a per-model value in the same or a higher file stays in force. The
 * environment variable beats every file, and a settings file's `env` block
 * sets it too, above the shell's value.
 */
export function effectiveWindow(home: string, projectRoot: string, env: NodeJS.ProcessEnv = process.env): EffectiveWindow {
  let window: number | undefined;
  let source: EffectiveWindow['source'] = 'auto';
  let byModel: Record<string, ModelWindow> = {};
  const notInForce: ModelWindow[] = [];
  let envValue = env[ENV_KEY];
  let envFrom: EffectiveWindow['envFrom'] = 'shell';
  for (const layer of settingsLayers(home, projectRoot)) {
    const s = readSettingsFile(layer.file);
    if (!s) continue;
    const top = validWindow(s.autoCompactWindow);
    if (top !== undefined) {
      notInForce.push(...Object.values(byModel));
      byModel = {};
      window = top;
      source = layer.name;
    }
    for (const [model, entry] of Object.entries(s.modelSettings ?? {})) {
      const v = entry?.autoCompactWindow;
      if (v !== 'auto' && validWindow(v) === undefined) continue;
      if (byModel[model]) notInForce.push(byModel[model]);
      byModel[model] = { model, window: v as number | 'auto', layer: layer.name };
    }
    const fromFile = (s.env as Record<string, unknown> | undefined)?.[ENV_KEY];
    if (typeof fromFile === 'string') { envValue = fromFile; envFrom = layer.name; }
  }
  const fromEnv = envValue ? parseEnvWindow(envValue) : undefined;
  if (fromEnv === undefined) return { window, source, byModel, notInForce };
  return { window: fromEnv, source: 'env', envFrom, byModel: {}, notInForce: [...notInForce, ...Object.values(byModel)] };
}

/** Codex's own cap, from ~/.codex/config.toml, if one is set. */
export function codexCompactLimit(home: string): number | undefined {
  try {
    const toml = fs.readFileSync(path.join(home, '.codex', 'config.toml'), 'utf8');
    for (const line of toml.split(/\r?\n/)) {
      if (/^\s*\[/.test(line)) return undefined; // top-level keys come before the first table
      const m = line.match(/^\s*model_auto_compact_token_limit\s*=\s*(\d+)/);
      if (m) return Number(m[1]);
    }
  } catch { /* no Codex config */ }
  return undefined;
}

const fmt = (n: number) => (n % 1_000_000 === 0 ? `${n / 1_000_000}M` : `${Math.round(n / 1000)}K`);
/** A window as an `--at` value that reads back to the same number. */
const atArg = (n: number) => (n % 1000 === 0 ? fmt(n) : String(n));

/**
 * Turn the 400K default on in a new project's `.claude/settings.json`, unless
 * that file already says something about the window or cannot be read.
 * Returns the line to print, or undefined when nothing changed.
 */
export function applyProjectDefault(projectRoot: string): string | undefined {
  const file = path.join(projectRoot, '.claude', 'settings.json');
  const s = readSettingsFile(file);
  if (!s || s.autoCompactWindow !== undefined) return undefined;
  writeSettingsFile(file, { ...s, autoCompactWindow: DEFAULT_AUTO_COMPACT_WINDOW });
  return `Claude Code compacts at ${fmt(DEFAULT_AUTO_COMPACT_WINDOW)} tokens in this project (.claude/settings.json); \`specweave autocompact off --project\` undoes it`;
}

export interface AutocompactOptions {
  at?: string;
  project?: boolean;
  /** Write `.claude/settings.local.json`: this project on this machine, above the project file. */
  local?: boolean;
  home?: string;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}

export async function autocompactCommand(action = 'status', opts: AutocompactOptions = {}): Promise<number> {
  const home = opts.home ?? os.homedir();
  const cwd = opts.cwd ?? process.cwd();
  const env = opts.env ?? process.env;
  const say = (line: string) => process.stdout.write(line + '\n');
  if (opts.project && opts.local) {
    process.stderr.write('Use --project (shared through git) or --local (this machine only), not both.\n');
    return 2;
  }
  const layers = settingsLayers(home, cwd);
  const layer = layers[opts.local ? 2 : opts.project ? 1 : 0];
  const target = layer.file;
  const where = opts.local ? '.claude/settings.local.json (this project, this machine only)'
    : opts.project ? '.claude/settings.json (this project, shared through git)' : target;

  if (action === 'on' || action === 'off') {
    const s = readSettingsFile(target);
    if (!s) { process.stderr.write(`Left ${target} alone: it is not valid JSON.\n`); return 1; }
    if (action === 'on') {
      const window = opts.at === undefined ? DEFAULT_AUTO_COMPACT_WINDOW : parseWindow(opts.at);
      if (window === undefined) { process.stderr.write('--at takes 100k to 1M tokens, for example 400k\n'); return 2; }
      s.autoCompactWindow = window;
      writeSettingsFile(target, s);
      // The write and what Claude Code will use are two facts: something above may still decide.
      say(`Wrote ${fmt(window)} to ${where}.`);
      const eff = effectiveWindow(home, cwd, env);
      const decides = layers.find((l) => l.name === eff.source);
      if (eff.source === 'env') {
        say(`It is not in force: ${describeSource(eff, layers)} overrides every settings file.`);
      } else if (decides && decides.name !== layer.name && eff.window !== window) {
        say(`It is not in force in this project: ${decides.file} still decides (${fmt(eff.window!)}).`);
        say(`To use ${fmt(window)} here: specweave autocompact on --local --at ${atArg(window)}`);
      }
      if (opts.local) {
        const note = localFileGitNote(target, cwd);
        if (note) say(note);
      }
    } else if (s.autoCompactWindow === undefined) {
      say(`No auto-compact window in ${where}; nothing to remove.`);
    } else {
      delete s.autoCompactWindow;
      writeSettingsFile(target, s);
      say(`Removed the auto-compact window from ${where}.`);
    }
  } else if (action !== 'status') {
    process.stderr.write(`Unknown action "${action}". Use on, off or status.\n`);
    return 2;
  }

  for (const line of autocompactStatus(home, cwd, env)) say(line);
  return 0;
}

/** Why a local settings file would still reach other people through Git, if it would. */
function localFileGitNote(file: string, cwd: string): string | undefined {
  const git = (...args: string[]) => spawnSync('git', args, { cwd }).status;
  if (git('ls-files', '--error-unmatch', file) === 0) {
    return '.claude/settings.local.json is tracked by git here, so it is shared; `git rm --cached .claude/settings.local.json` and ignore it to keep it to this machine.';
  }
  return git('check-ignore', '-q', file) === 1
    ? '.claude/settings.local.json is not ignored by git here; add it to .gitignore to keep it to this machine.'
    : undefined; // ignored, not a repository, or no git
}

/** The file or variable that decides the window, as status names it. */
function describeSource(eff: EffectiveWindow, layers: SettingsLayer[]): string {
  const file = (name: string) => layers.find((l) => l.name === name)!.file;
  if (eff.source !== 'env') return file(eff.source);
  return eff.envFrom === 'shell' ? `${ENV_KEY} in this shell` : `${ENV_KEY} under "env" in ${file(eff.envFrom!)}`;
}

/** What `autocompact status` prints. */
export function autocompactStatus(home: string, projectRoot: string, env: NodeJS.ProcessEnv = process.env): string[] {
  const eff = effectiveWindow(home, projectRoot, env);
  const layers = settingsLayers(home, projectRoot);
  const file = (name: string) => layers.find((l) => l.name === name)!.file;
  const size = (v: number | 'auto') => (v === 'auto' ? 'auto' : fmt(v));
  const lines = [eff.window === undefined
    ? 'Claude Code: picks its own window. From Claude Code 2.1.334 that is near 400K tokens on most current 1M-context models (rolling out); older versions wait until about 967K. `specweave autocompact on` sets 400K on any version, unless a project sets its own window.'
    : `Claude Code: compacts at ${fmt(eff.window)} tokens, or the model's window if smaller (from ${describeSource(eff, layers)}).`];
  for (const m of Object.values(eff.byModel)) {
    lines.push(`  ${m.model}: ${m.window === 'auto' ? 'its own window (auto)' : `${fmt(m.window)} tokens`} (set for that model in ${file(m.layer)}; replaces the value above)`);
  }
  for (const m of eff.notInForce) {
    const winner = eff.byModel[m.model];
    if (m.window === (winner ? winner.window : eff.window)) continue; // the same window decides: nothing lost
    const decider = winner ? `the value for that model in ${file(winner.layer)}` : describeSource(eff, layers);
    lines.push(`  ${m.model}: ${size(m.window)} (set for that model in ${file(m.layer)}) is not in force; ${decider} replaces it.${restoreHint(m, eff, winner)}`);
  }
  const codex = codexCompactLimit(home);
  lines.push(codex === undefined
    ? 'Codex: compacts on its own schedule; set model_auto_compact_token_limit in ~/.codex/config.toml to cap it.'
    : `Codex: compacts at ${fmt(codex)} tokens (model_auto_compact_token_limit in ~/.codex/config.toml).`);
  return lines;
}

/**
 * How to put a value you saved with `/autocompact` (user settings) back in
 * force in this project. Empty for values from other files, and where no
 * command of ours would do it.
 */
function restoreHint(m: ModelWindow, eff: EffectiveWindow, winner: ModelWindow | undefined): string {
  if (m.layer !== 'user') return '';
  if (eff.source === 'env') {
    return eff.envFrom === 'shell' ? ' Unset the variable to use it.' : ' Remove the variable from that file to use it.';
  }
  // A per-model value in the local file beats anything `--local` can write.
  if (winner?.layer === 'local') return ' Change that value to use it.';
  if (m.window !== 'auto') return ` To keep ${fmt(m.window)} in this project: specweave autocompact on --local --at ${atArg(m.window)}`;
  if (winner) return ''; // a project per-model value: only editing that file restores auto
  return eff.source === 'local'
    ? ' To follow Claude Code\'s own window here: specweave autocompact off --local'
    : ' To follow Claude Code\'s own window here: specweave autocompact off --project (for everyone who shares the project)';
}
