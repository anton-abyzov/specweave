import * as fs from 'fs';
import * as path from 'path';
import { readSpecAcs, deriveAcStatus, type AcEntry } from './verify-runner.js';
import { loadTaskBoard } from './task-board.js';
import { tasksFileFor } from './tasks-source.js';
import { listActiveIncrementIds, incrementsDir } from './resolve-increment.js';

export function pendingCriteria(dir: string): AcEntry[] {
  const live = readSpecAcs(dir).filter(a => a.proof);
  return live.length ? deriveAcStatus(live, loadTaskBoard(dir)).filter(a => !a.done) : [];
}

// Only task definitions go in Markdown. Their status comes from the proof ledger.
export function appendProofTasks(dir: string, id: string, pending: AcEntry[]): string {
  const file = tasksFileFor(dir);
  const known = new Set(loadTaskBoard(dir).tasks.map(t => t.id));
  const additions: string[] = [];
  const steps = pending.map(ac => {
    const task = 'T-PROOF-' + ac.id;
    const step = `Observe on real devices: ${ac.text}
Save the device receipt inside this increment. Quote the observer's words.
specweave ac prove ${id} ${ac.id} --observed-by <person> --observed-at <ISO-time> --devices <names> --evidence <file> --words "<quote>"`;
    if (!known.has(task)) {
      additions.push(`### ${task} Observe ${ac.id} on real devices\n- AC: ${ac.id}\n\n${step}\n`);
      known.add(task);
    }
    return task + '\n' + step;
  });
  if (additions.length) {
    const heading = file.endsWith('spec.md') && !/^## Tasks\s*$/m.test(fs.readFileSync(file, 'utf8')) ? '## Tasks\n\n' : '';
    fs.appendFileSync(file, '\n\n' + heading + additions.join('\n'));
  }
  return steps.join('\n');
}

export function pendingListings(root: string, type?: string): string[] {
  const lines: string[] = [];
  for (const id of listActiveIncrementIds(root)) {
    const dir = path.join(incrementsDir(root), id);
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(dir, 'metadata.json'), 'utf8'));
      if (meta.status !== 'shipped_awaiting_proof' || (type && type !== meta.type)) continue;
      const since = Date.parse(meta.pendingProof?.since ?? meta.lastActivity ?? meta.created);
      const age = Number.isFinite(since) ? Math.max(0, Math.floor((Date.now() - since) / 86400000)) + 'd' : 'unknown age';
      const open = pendingCriteria(dir).map(a => a.id).join(', ');
      lines.push(`${id} shipped_awaiting_proof (${age}): ${open || 'proof recorded, ready to complete'}`);
    } catch { /* Ignore unreadable metadata as in increment resolution. */ }
  }
  return lines;
}
