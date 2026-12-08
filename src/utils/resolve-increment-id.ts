/**
 * Resolve a full ID, exact numeric alias, or immutable UUID without prefix guessing.
 * After a miss, an id that an increment carried before a renumber
 * (`metadata.previousIds`) still resolves to its current folder.
 */
import * as fs from 'fs';
import * as path from 'path';
import { compareIncrementIds, matchIncrementIds, parseIncrementId } from './increment-id-validator.js';

export function resolveIncrementId(incrementId: string, projectRoot: string): string | string[] | null {
  const incrementsDir = path.join(projectRoot, '.specweave', 'increments');
  let entries: string[];
  try {
    entries = fs.readdirSync(incrementsDir)
      .filter((entry) => parseIncrementId(entry, { allowLegacy: true }) && fs.statSync(path.join(incrementsDir, entry)).isDirectory());
  } catch { return null; }
  const exact = entries.find((entry) => entry === incrementId);
  if (exact) return exact;
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(incrementId);
  const matches = !uuid ? matchIncrementIds(entries, incrementId) : entries.filter((entry) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(incrementsDir, entry, 'metadata.json'), 'utf8')).uuid?.toLowerCase() === incrementId.toLowerCase();
    } catch { return false; }
  }).sort(compareIncrementIds);
  if (matches.length === 0 && !uuid) {
    const renamed = entries.filter((entry) => previousIds(path.join(incrementsDir, entry)).some((old) => matchIncrementIds([old], incrementId).length > 0))
      .sort(compareIncrementIds);
    return renamed.length === 0 ? null : renamed.length === 1 ? renamed[0] : renamed;
  }
  return matches.length === 0 ? null : matches.length === 1 ? matches[0] : matches;
}

function previousIds(dir: string): string[] {
  try {
    const list = JSON.parse(fs.readFileSync(path.join(dir, 'metadata.json'), 'utf8')).previousIds;
    return Array.isArray(list) ? list.filter((item: unknown): item is string => typeof item === 'string') : [];
  } catch { return []; }
}
