import { parseIncrementId, parseIncrementAlias, formatIncrementNumber } from '../../utils/increment-id-validator.js';
/**
 * Duplicate Detector - Scan filesystem and detect duplicate increments
 *
 * Detects increments that exist in multiple locations (active, archive, abandoned)
 * or have the same increment number with different names.
 *
 * Part of increment 0033: Duplicate Increment Prevention System
 */

import * as fs from '../../utils/fs-native.js';
import * as path from 'path';
import * as nodePath from 'node:path';
import * as nodeFs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { glob } from '../../utils/glob-native.js';
import { IncrementStatus } from '../types/increment-metadata.js';

/**
 * Report of all duplicates found
 */
export interface DuplicateReport {
  duplicates: Duplicate[];
  totalChecked: number;
  duplicateCount: number;
}

/**
 * A duplicate increment (same number in multiple locations or with different names)
 */
export interface Duplicate {
  incrementNumber: string;
  locations: IncrementLocation[];
  recommendedWinner: IncrementLocation;
  losingVersions: IncrementLocation[];
  resolutionReason: string;
}

/**
 * Information about an increment location
 */
export interface IncrementLocation {
  path: string;
  name: string;
  status: IncrementStatus;
  lastActivity: string;
  fileCount: number;
  totalSize: number;
  hasReports: boolean;
  hasGitHubLink: boolean;
}

/**
 * Scan all increment folders and detect duplicates
 */
export async function detectAllDuplicates(
  rootDir: string
): Promise<DuplicateReport> {
  const incrementsDir = path.join(rootDir, '.specweave', 'increments');

  // Check if increments directory exists
  if (!await fs.pathExists(incrementsDir)) {
    return {
      duplicates: [],
      totalChecked: 0,
      duplicateCount: 0
    };
  }

  // Scan all locations in parallel
  const [active, archived, abandoned, paused, backlog] = await Promise.all([
    scanDirectory(incrementsDir, false),
    scanDirectory(path.join(incrementsDir, '_archive'), false),
    scanDirectory(path.join(incrementsDir, '_abandoned'), false),
    scanDirectory(path.join(incrementsDir, '_paused'), false),
    scanDirectory(path.join(incrementsDir, '_backlog'), false)
  ]);

  // Group by increment number
  const byNumber = new Map<string, IncrementLocation[]>();
  const allIncrements = [...active, ...archived, ...abandoned, ...paused, ...backlog];

  for (const inc of allIncrements) {
    const number = extractIncrementNumber(inc.name);
    if (!number) continue; // Skip non-increment folders

    if (!byNumber.has(number)) {
      byNumber.set(number, []);
    }
    byNumber.get(number)!.push(inc);
  }

  // Find duplicates (increment number exists in >1 location or >1 name)
  const duplicates: Duplicate[] = [];
  byNumber.forEach((locations, number) => {
    if (locations.length > 1) {
      // Duplicate found!
      const winner = selectWinner(locations);
      duplicates.push({
        incrementNumber: number,
        locations,
        recommendedWinner: winner,
        losingVersions: locations.filter(l => l !== winner),
        resolutionReason: explainWinner(winner, locations)
      });
    }
  });

  return {
    duplicates,
    totalChecked: allIncrements.length,
    duplicateCount: duplicates.length
  };
}

/**
 * Detect duplicates for a specific increment number
 *
 * Returns ALL increments that have the given number, even if there's only one.
 * This is used for validation before creating a new increment.
 */
export async function detectDuplicatesByNumber(
  incrementNumber: string,
  rootDir: string
): Promise<IncrementLocation[]> {
  const incrementsDir = path.join(rootDir, '.specweave', 'increments');

  // Check if increments directory exists
  if (!await fs.pathExists(incrementsDir)) {
    return [];
  }

  // Normalize to the identity key: number (min four-digit padding) plus the
  // optional letter suffix. "0657" matches only unsuffixed 0657-* folders;
  // "0657E" matches only 0657E-* folders.
  const alias = parseIncrementAlias(String(incrementNumber));
  if (!alias) {
    return [];
  }
  const normalizedNumber = formatIncrementNumber(alias.number) + alias.suffix;

  // Scan all locations in parallel
  const [active, archived, abandoned, paused, backlog] = await Promise.all([
    scanDirectory(incrementsDir, false),
    scanDirectory(path.join(incrementsDir, '_archive'), false),
    scanDirectory(path.join(incrementsDir, '_abandoned'), false),
    scanDirectory(path.join(incrementsDir, '_paused'), false),
    scanDirectory(path.join(incrementsDir, '_backlog'), false)
  ]);

  // Combine all increments and filter by number
  const allIncrements = [...active, ...archived, ...abandoned, ...paused, ...backlog];
  const matchingIncrements = allIncrements.filter(inc => {
    const number = extractIncrementNumber(inc.name);
    return number === normalizedNumber;
  });

  return matchingIncrements;
}

/**
 * Scan a directory for increment folders
 */
async function scanDirectory(
  dir: string,
  throwOnError: boolean = false
): Promise<IncrementLocation[]> {
  try {
    // Check if directory exists
    if (!await fs.pathExists(dir)) {
      return [];
    }

    // Find all directories matching increment pattern (####-*)
    const entries = await fs.readdir(dir);
    const allPaths = entries.filter(name => parseIncrementId(name, { allowLegacy: true })).map(name => path.join(dir, name));

    const locations: IncrementLocation[] = [];

    for (const incPath of allPaths) {
      try {
        const stats = await fs.stat(incPath);
        if (!stats.isDirectory()) continue;

        const name = path.basename(incPath);

        // Skip nested .specweave folders
        if (incPath.includes('.specweave/increments/.specweave')) {
          continue;
        }

        // Read metadata
        const metadataPath = path.join(incPath, 'metadata.json');
        let metadata: any = {
          status: 'unknown',
          lastActivity: new Date(stats.mtime).toISOString()
        };

        if (await fs.pathExists(metadataPath)) {
          try {
            metadata = await fs.readJson(metadataPath);
          } catch (error) {
            // Skip corrupted metadata (will be caught by validation)
          }
        }

        // Count files recursively
        const allFiles = await glob(path.join(incPath, '**/*'));
        const fileCount = allFiles.filter(async f => {
          try {
            const fstats = await fs.stat(f);
            return fstats.isFile();
          } catch {
            return false;
          }
        }).length;

        // Calculate total size
        let totalSize = 0;
        for (const file of allFiles) {
          try {
            const fstats = await fs.stat(file);
            if (fstats.isFile()) {
              totalSize += fstats.size;
            }
          } catch {
            // Skip files we can't read
          }
        }

        // Check for reports folder
        const reportsDir = path.join(incPath, 'reports');
        const hasReports = await fs.pathExists(reportsDir);

        // Check for GitHub link in metadata
        const hasGitHubLink = metadata.github && metadata.github.issue;

        locations.push({
          path: incPath,
          name,
          status: metadata.status || 'unknown',
          lastActivity: metadata.lastActivity || new Date(stats.mtime).toISOString(),
          fileCount,
          totalSize,
          hasReports,
          hasGitHubLink
        });
      } catch (error) {
        // Skip increments we can't read
        if (throwOnError) throw error;
      }
    }

    return locations;
  } catch (error) {
    if (throwOnError) throw error;
    return [];
  }
}

/**
 * Extract the duplicate-identity key from an increment name.
 *
 * The key is the number (min four-digit padding) PLUS the optional letter
 * suffix, uppercased: "0001-feature" → "0001", "0657E-import" → "0657E".
 * Suffixed IDs (E = external/imported, other letters = platform/variant
 * suffixes) are distinct increments, never duplicates of their base number.
 */
function extractIncrementNumber(name: string): string | null {
  const parsed = parseIncrementId(name, { allowLegacy: true });
  return parsed ? parsed.numberText + parsed.suffix.toUpperCase() : null;
}

/**
 * Status priority for winner selection (higher = better)
 */
const STATUS_PRIORITY: Record<string, number> = {
  active: 5,
  completed: 4,
  paused: 3,
  backlog: 2,
  abandoned: 1,
  unknown: 0
};

/**
 * Location priority for winner selection (higher = better)
 */
const LOCATION_PRIORITY: Record<string, number> = {
  active: 3,
  archive: 2,
  abandoned: 1
};

/**
 * Get location type from path
 */
function getLocationType(loc: IncrementLocation): string {
  if (loc.path.includes('_abandoned')) return 'abandoned';
  if (loc.path.includes('_archive')) return 'archive';
  return 'active';
}

/**
 * Get status priority for a location
 */
function getStatusPriority(loc: IncrementLocation): number {
  return STATUS_PRIORITY[loc.status] ?? 0;
}

/**
 * Get location priority for a location
 */
function getLocationPriority(loc: IncrementLocation): number {
  return LOCATION_PRIORITY[getLocationType(loc)];
}

/**
 * Select winning version based on priority rules
 */
function selectWinner(locations: IncrementLocation[]): IncrementLocation {
  const sorted = [...locations].sort((a, b) => {
    // 1. Status priority
    const statusDiff = getStatusPriority(b) - getStatusPriority(a);
    if (statusDiff !== 0) return statusDiff;

    // 2. Most recent activity
    const timeDiff = new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime();
    if (timeDiff !== 0) return timeDiff;

    // 3. Most complete (more files)
    const fileDiff = b.fileCount - a.fileCount;
    if (fileDiff !== 0) return fileDiff;

    // 4. Location preference (active > _archive > _abandoned)
    return getLocationPriority(b) - getLocationPriority(a);
  });

  return sorted[0];
}

/**
 * Explain why this version won
 */
function explainWinner(
  winner: IncrementLocation,
  all: IncrementLocation[]
): string {
  const reasons: string[] = [];
  const winnerStatusPriority = getStatusPriority(winner);
  const winnerTime = new Date(winner.lastActivity).getTime();
  const winnerLocation = getLocationType(winner);
  const winnerLocationPriority = getLocationPriority(winner);

  // Check status
  if (all.some(loc => loc !== winner && getStatusPriority(loc) < winnerStatusPriority)) {
    reasons.push(`Higher status (${winner.status})`);
  }

  // Check recency
  if (all.some(loc => loc !== winner && new Date(loc.lastActivity).getTime() < winnerTime)) {
    const date = new Date(winner.lastActivity).toISOString().split('T')[0];
    reasons.push(`Most recent activity (${date})`);
  }

  // Check completeness
  if (all.some(loc => loc !== winner && loc.fileCount < winner.fileCount)) {
    reasons.push(`Most complete (${winner.fileCount} files)`);
  }

  // Check location
  if (all.some(loc => loc !== winner && getLocationPriority(loc) < winnerLocationPriority)) {
    reasons.push(`In ${winnerLocation} location`);
  }

  return reasons.length > 0 ? reasons.join(', ') : 'Default selection';
}

// ============================================================================
// Collision keys and Git-aware collision checks (increment 1716)
// ============================================================================


const LIFECYCLE_DIRS = ['_archive', '_abandoned', '_paused', '_backlog'];
const INCREMENTS_REL = '.specweave/increments';

/**
 * The one identity key for duplicate checks: canonical number plus the
 * uppercased letter suffix. "0657-x" and "657-y" collide; "0657E-x" does not.
 */
export function collisionKey(id: string): string | null {
  return extractIncrementNumber(id);
}

/** Git with checkout variables removed so hooks cannot redirect it. */
function gitEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_PREFIX']) delete env[key];
  return env;
}

function gitOut(root: string, args: string[], input?: string): string {
  return execFileSync('git', ['-C', root, ...args], {
    env: gitEnv(), encoding: 'utf8', input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    timeout: 15000, maxBuffer: 256 * 1024 * 1024,
  });
}

/** One increment folder seen in a Git tree. */
export interface TreeIncrement { name: string; lifecycle: string; tree: string; source: string }

function parseTree(buffer: Buffer, start: number, end: number): Array<{ mode: string; name: string; sha: string }> {
  const entries: Array<{ mode: string; name: string; sha: string }> = [];
  let i = start;
  while (i < end) {
    const space = buffer.indexOf(0x20, i);
    const nul = buffer.indexOf(0, space);
    const mode = buffer.toString('utf8', i, space);
    const name = buffer.toString('utf8', space + 1, nul);
    const sha = buffer.toString('hex', nul + 1, nul + 21);
    entries.push({ mode, name, sha });
    i = nul + 21;
  }
  return entries;
}

/** Read many tree objects with one `cat-file --batch` call. Missing objects are skipped. */
function readTrees(root: string, objects: string[]): Map<string, Array<{ mode: string; name: string; sha: string }>> {
  const result = new Map<string, Array<{ mode: string; name: string; sha: string }>>();
  if (objects.length === 0) return result;
  const run = spawnSync('git', ['-C', root, 'cat-file', '--batch'], {
    env: gitEnv(), input: objects.join('\n') + '\n', timeout: 15000, maxBuffer: 512 * 1024 * 1024,
  });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error(`git cat-file failed: ${run.stderr?.toString().trim()}`);
  const out = run.stdout as Buffer;
  let pos = 0;
  for (const object of objects) {
    const eol = out.indexOf(0x0a, pos);
    if (eol < 0) break;
    const header = out.toString('utf8', pos, eol).split(' ');
    pos = eol + 1;
    if (header[1] === 'missing' || header[1] === 'ambiguous' || header.length < 3) continue;
    const size = Number(header[2]);
    if (header[1] === 'tree') result.set(object, parseTree(out, pos, pos + size));
    pos += size + 1;
  }
  return result;
}

function repoPrefix(root: string): string {
  return gitOut(root, ['rev-parse', '--show-prefix']).trim();
}

/**
 * Increment folders in HEAD and in every last-fetched `refs/remotes/*` head,
 * read from Git objects only (no network). Trees shared by several refs are
 * read once. A ref without `.specweave/increments` contributes nothing; a
 * real Git failure throws.
 */
export function upstreamIncrements(root: string, options: { head?: boolean; remotes?: boolean; extraRefs?: string[] } = {}): TreeIncrement[] {
  const prefix = repoPrefix(root);
  const refs: string[] = [];
  if (options.head !== false) refs.push('HEAD');
  refs.push(...(options.extraRefs ?? []));
  if (options.remotes !== false) {
    for (const line of gitOut(root, ['for-each-ref', '--format=%(refname) %(objecttype)', 'refs/remotes']).split('\n')) {
      const [ref, type] = line.trim().split(' ');
      if (ref && type === 'commit' && !ref.endsWith('/HEAD')) refs.push(ref);
    }
  }
  if (refs.length === 0) return [];
  // Resolve each ref's increments tree to a sha, then read each distinct tree once.
  const check = spawnSync('git', ['-C', root, 'cat-file', '--batch-check'], {
    env: gitEnv(), input: refs.map((ref) => `${ref}:${prefix}${INCREMENTS_REL}`).join('\n') + '\n', timeout: 15000, maxBuffer: 64 * 1024 * 1024,
  });
  if (check.error) throw check.error;
  if (check.status !== 0) throw new Error(`git cat-file failed: ${check.stderr?.toString().trim()}`);
  const shaToRef = new Map<string, string>();
  check.stdout.toString('utf8').split('\n').forEach((line, index) => {
    const [sha, type] = line.split(' ');
    if (type === 'tree' && index < refs.length && !shaToRef.has(sha)) shaToRef.set(sha, refs[index]);
  });
  const tops = readTrees(root, [...shaToRef.keys()]);
  const lifecycleTrees = new Map<string, { ref: string; lifecycle: string }>();
  const found = new Map<string, TreeIncrement>();
  const add = (name: string, lifecycle: string, tree: string, source: string) => {
    if (!parseIncrementId(name, { allowLegacy: true })) return;
    const key = `${lifecycle}/${name}/${tree}`;
    if (!found.has(key)) found.set(key, { name, lifecycle, tree, source });
  };
  for (const [sha, entries] of tops) {
    const ref = shaToRef.get(sha)!;
    for (const entry of entries) {
      if (entry.mode !== '40000') continue;
      if (LIFECYCLE_DIRS.includes(entry.name)) {
        if (!lifecycleTrees.has(entry.sha)) lifecycleTrees.set(entry.sha, { ref, lifecycle: entry.name });
      } else add(entry.name, '', entry.sha, ref);
    }
  }
  for (const [sha, entries] of readTrees(root, [...lifecycleTrees.keys()])) {
    const { ref, lifecycle } = lifecycleTrees.get(sha)!;
    for (const entry of entries) if (entry.mode === '40000') add(entry.name, lifecycle, entry.sha, ref);
  }
  return [...found.values()];
}

/** The increment folder (and lifecycle) a repo-relative path belongs to. */
function folderOf(relPath: string): { name: string; lifecycle: string } | null {
  const marker = `${INCREMENTS_REL}/`;
  if (!relPath.startsWith(marker)) return null;
  const parts = relPath.slice(marker.length).split('/');
  let lifecycle = '';
  if (LIFECYCLE_DIRS.includes(parts[0])) lifecycle = parts.shift()!;
  if (parts.length < 2 || !parseIncrementId(parts[0], { allowLegacy: true })) return null;
  return { name: parts[0], lifecycle };
}

function readUuidFromObject(root: string, object: string): string | null {
  try { return JSON.parse(gitOut(root, ['cat-file', 'blob', object])).uuid?.toLowerCase() ?? null; }
  catch { return null; }
}

/** Increment folders on disk across lifecycle dirs, for warnings. */
export function workingTreeCollisions(root: string): Map<string, string[]> {
  const byKey = new Map<string, string[]>();
  const base = nodePath.join(root, INCREMENTS_REL);
  for (const lifecycle of ['', ...LIFECYCLE_DIRS]) {
    let names: string[];
    try { names = nodeFs.readdirSync(nodePath.join(base, lifecycle)); } catch { continue; }
    for (const name of names) {
      const key = collisionKey(name);
      if (!key) continue;
      try { if (!nodeFs.statSync(nodePath.join(base, lifecycle, name)).isDirectory()) continue; } catch { continue; }
      const rel = lifecycle ? `${lifecycle}/${name}` : name;
      byKey.set(key, [...(byKey.get(key) ?? []), rel]);
    }
  }
  for (const [key, list] of byKey) {
    // The same folder name in two lifecycle dirs is one increment moved, still
    // a problem but not a number collision; keep only keys with distinct names.
    if (new Set(list.map((rel) => rel.split('/').pop())).size < 2) byKey.delete(key);
  }
  return byKey;
}

export interface StagedCollision {
  staged: string;
  key: string;
  others: Array<{ name: string; where: string }>;
}

export interface StagedCheckResult {
  collisions: StagedCollision[];
  /** Working-tree duplicates that are not part of this commit: warn only. */
  warnings: Array<{ key: string; folders: string[] }>;
}

/**
 * Check only the increment folders this commit adds. A staged folder that is
 * new to HEAD collides when another folder with the same collision key, but a
 * different name and uuid, exists in the index, in HEAD or in any last-fetched
 * remote-tracking ref. Folders this commit removes or renames away are ignored.
 */
export function checkStagedCollisions(root: string): StagedCheckResult {
  const prefix = repoPrefix(root);
  const strip = (file: string) => (prefix && file.startsWith(prefix) ? file.slice(prefix.length) : file);
  const status = gitOut(root, ['diff', '--cached', '--name-status', '-z', '-M', '--diff-filter=ADR', '--', INCREMENTS_REL]).split('\0');
  const stagedFolders = new Map<string, string>(); // name -> repo-relative folder path
  for (let i = 0; i < status.length; i++) {
    const code = status[i];
    if (!code) continue;
    const target = code.startsWith('R') ? (i++, status[++i]) : status[++i];
    if (code === 'D') continue;
    const folder = folderOf(strip(target));
    if (folder) stagedFolders.set(folder.name, folderPath(prefix, folder));
  }
  const index = new Map<string, string>(); // name -> repo-relative folder path in the index
  for (const file of gitOut(root, ['ls-files', '-z', '--full-name', '--', INCREMENTS_REL]).split('\0')) {
    const folder = file ? folderOf(strip(file)) : null;
    if (folder && !index.has(folder.name)) index.set(folder.name, folderPath(prefix, folder));
  }
  const headNames = new Set(upstreamIncrements(root, { remotes: false }).map((entry) => entry.name));
  const remote = upstreamIncrements(root, { head: false });
  // Names this commit removes (in HEAD, gone from the index) do not count.
  const removed = new Set([...headNames].filter((name) => !index.has(name)));
  const result: StagedCheckResult = { collisions: [], warnings: [] };
  for (const [name, folder] of stagedFolders) {
    if (headNames.has(name)) continue; // existing increment: new files or a lifecycle move
    const key = collisionKey(name)!;
    const ours = readUuidFromObject(root, `:${folder}/metadata.json`);
    const same = (theirs: string | null) => !!ours && ours === theirs;
    const others = new Map<string, string>();
    for (const [other, otherPath] of index) {
      if (other === name || collisionKey(other) !== key) continue;
      if (same(readUuidFromObject(root, `:${otherPath}/metadata.json`))) continue;
      others.set(other, headNames.has(other) ? 'HEAD' : 'index');
    }
    for (const entry of remote) {
      if (entry.name === name || removed.has(entry.name) || others.has(entry.name)) continue;
      if (collisionKey(entry.name) !== key) continue;
      if (same(readUuidFromObject(root, `${entry.tree}:metadata.json`))) continue;
      others.set(entry.name, entry.source.replace(/^refs\/remotes\//, ''));
    }
    if (others.size > 0) result.collisions.push({ staged: name, key, others: [...others].map(([n, where]) => ({ name: n, where })) });
  }
  for (const [key, folders] of workingTreeCollisions(root)) {
    if (!result.collisions.some((collision) => collision.key === key)) result.warnings.push({ key, folders });
  }
  return result;
}

function folderPath(prefix: string, folder: { name: string; lifecycle: string }): string {
  return `${prefix}${INCREMENTS_REL}/${folder.lifecycle ? folder.lifecycle + '/' : ''}${folder.name}`;
}
