/**
 * Reading an increment never writes its metadata.json.
 *
 * Read-only commands such as `specweave status` used to rewrite every file
 * that lacked a default field (externalLinks, priority), dropping the trailing
 * newline and unescaping characters on the way, so Git checkouts never came
 * back clean. read() and getAll() now return the corrected object and leave
 * the file alone; write() still persists real changes and ends the file with
 * a newline.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { MetadataManager } from '../../../src/core/increment/metadata-manager.js';
import { IncrementStatus, type IncrementMetadata } from '../../../src/core/types/increment-metadata.js';

/** The schema defaults read() fills in that the IncrementMetadata type does not declare. */
type ReadMetadata = IncrementMetadata & { externalLinks?: unknown; priority?: string };

/** A fixed past time, so any rewrite shows up as a changed mtime. */
const PAST = new Date('2026-01-01T00:00:00.000Z');

describe('MetadataManager reads without writing', () => {
  let root: string;
  let originalCwd: string;

  const incrementDir = (id: string) => path.join(root, '.specweave', 'increments', id);
  const metaPath = (id: string) => path.join(incrementDir(id), 'metadata.json');

  /** Writes a metadata.json exactly as given and pins its mtime to PAST. */
  const seed = (id: string, content: string): void => {
    fs.mkdirSync(incrementDir(id), { recursive: true });
    fs.writeFileSync(path.join(incrementDir(id), 'spec.md'), `# ${id}\n`, 'utf-8');
    fs.writeFileSync(metaPath(id), content, 'utf-8');
    fs.utimesSync(metaPath(id), PAST, PAST);
  };

  const snapshot = (id: string) => ({
    bytes: fs.readFileSync(metaPath(id)),
    mtimeMs: fs.statSync(metaPath(id)).mtimeMs,
  });

  /** A file as a person or another tool writes it: no externalLinks, no priority, an escaped dash, a trailing newline. */
  const handWritten = (id: string): string =>
    '{\n' +
    `  "id": "${id}",\n` +
    '  "title": "Plan \\u2014 first pass",\n' +
    '  "status": "planned",\n' +
    '  "type": "feature",\n' +
    '  "created": "2026-10-24T00:00:00.000Z",\n' +
    '  "lastActivity": "2026-10-24T00:00:00.000Z"\n' +
    '}\n';

  beforeEach(() => {
    originalCwd = process.cwd();
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-metadata-read-pure-'));
    fs.mkdirSync(path.join(root, '.specweave', 'increments'), { recursive: true });
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('returns the defaults and leaves a file lacking externalLinks and priority byte-identical', () => {
    const id = '0001-sample';
    seed(id, handWritten(id));
    const before = snapshot(id);

    const metadata: ReadMetadata = MetadataManager.read(id, root);

    expect(metadata.externalLinks).toEqual({});
    expect(metadata.priority).toBe('medium');
    expect(metadata.status).toBe(IncrementStatus.PLANNED);
    const after = snapshot(id);
    expect(after.bytes.equals(before.bytes)).toBe(true);
    expect(after.mtimeMs).toBe(before.mtimeMs);
  });

  it('does not write legacy repairs back on read either', () => {
    const id = '0002-legacy';
    const content = JSON.stringify({
      id: '0002',
      status: 'superseded',
      type: 'enhancement',
      createdAt: '2025-11-11T10:00:00.000Z',
    });
    seed(id, content);
    const before = snapshot(id);

    const metadata = MetadataManager.read(id, root);

    expect(metadata.id).toBe(id);
    expect(metadata.status).toBe(IncrementStatus.ABANDONED);
    expect(metadata.type).toBe('feature');
    expect(metadata.created).toBe('2025-11-11T10:00:00.000Z');
    const after = snapshot(id);
    expect(after.bytes.equals(before.bytes)).toBe(true);
    expect(after.mtimeMs).toBe(before.mtimeMs);
  });

  it('write() ends the file with a newline', () => {
    const id = '0003-written';
    seed(id, handWritten(id));

    const metadata = MetadataManager.read(id, root);
    MetadataManager.write(id, { ...metadata, status: IncrementStatus.ACTIVE }, root);

    const written = fs.readFileSync(metaPath(id), 'utf-8');
    expect(written.endsWith('}\n')).toBe(true);
    expect(written.endsWith('\n\n')).toBe(false);
    expect(JSON.parse(written).status).toBe(IncrementStatus.ACTIVE);
  });

  it('getAll() over several such files changes none of them', () => {
    const ids = ['0001-alpha', '0002-beta', '0003-gamma'];
    for (const id of ids) seed(id, handWritten(id));
    const before = ids.map(snapshot);
    process.chdir(root);

    const all: ReadMetadata[] = MetadataManager.getAll();

    expect(all.map((m) => m.id)).toEqual(ids);
    for (const metadata of all) expect(metadata.externalLinks).toEqual({});
    ids.forEach((id, index) => {
      const after = snapshot(id);
      expect(after.bytes.equals(before[index].bytes)).toBe(true);
      expect(after.mtimeMs).toBe(before[index].mtimeMs);
    });
  });
});
