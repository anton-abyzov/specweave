/**
 * A status this CLI does not know (written by a newer SpecWeave) must survive
 * every read and incidental write. An older CLI once turned another
 * increment's `shipped_awaiting_proof` into `planned` while completing an
 * unrelated increment; the file on disk is the record, the fallback is a view.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { MetadataManager } from '../../../../src/core/increment/metadata-manager.js';
import { completeIncrement } from '../../../../src/core/increment/status-commands.js';
import { IncrementStatus, UNKNOWN_STATUS_FALLBACK } from '../../../../src/core/types/increment-metadata.js';

const FUTURE = '0001-from-a-newer-cli';
const OTHER = '0002-ordinary-work';
const FUTURE_STATUS = 'status_from_the_future';

/** Exactly what a newer CLI would write: 2-space JSON and a trailing newline. */
function futureBytes(extra: Record<string, unknown> = {}): string {
  return `${JSON.stringify(
    {
      id: FUTURE,
      uuid: '11111111-2222-4333-8444-555555555555',
      status: FUTURE_STATUS,
      type: 'feature',
      priority: 'P1',
      created: '2026-12-24T06:03:51.359Z',
      lastActivity: '2026-12-24T06:03:51.359Z',
      updated: '2026-12-24T06:03:51.359Z',
      fieldFromTheFuture: { keep: ['me'] },
      ...extra,
    },
    null,
    2,
  )}\n`;
}

describe('an unrecognized status in metadata.json is never rewritten', () => {
  let root: string;
  let previousCwd: string;
  const dir = (id: string) => path.join(root, '.specweave', 'increments', id);
  const metaPath = (id: string) => path.join(dir(id), 'metadata.json');
  const bytes = (id: string) => fs.readFileSync(metaPath(id), 'utf-8');

  beforeEach(() => {
    previousCwd = process.cwd();
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sw-unknown-status-')));
    fs.mkdirSync(dir(FUTURE), { recursive: true });
    fs.mkdirSync(dir(OTHER), { recursive: true });
    fs.writeFileSync(path.join(root, '.specweave', 'config.json'), '{}\n');
    fs.writeFileSync(metaPath(FUTURE), futureBytes());
    fs.writeFileSync(
      metaPath(OTHER),
      `${JSON.stringify(
        {
          id: OTHER,
          status: 'active',
          type: 'feature',
          priority: 'P1',
          created: '2026-12-25T00:00:00.000Z',
          lastActivity: '2026-12-25T00:00:00.000Z',
          updated: '2026-12-25T00:00:00.000Z',
        },
        null,
        2,
      )}\n`,
    );
    process.chdir(root);
  });

  afterEach(() => {
    process.chdir(previousCwd);
    fs.rmSync(root, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('read() leaves the file byte-identical and shows the fallback in memory', () => {
    const before = bytes(FUTURE);
    const metadata = MetadataManager.read(FUTURE, root);
    expect(metadata.status).toBe(UNKNOWN_STATUS_FALLBACK);
    expect(bytes(FUTURE)).toBe(before);
    expect(fs.existsSync(`${metaPath(FUTURE)}.tmp`)).toBe(false);
  });

  it('getAll() keeps the increment visible without touching its file', () => {
    const before = bytes(FUTURE);
    const all = MetadataManager.getAll();
    expect(all.map((m) => m.id)).toEqual([FUTURE, OTHER]);
    expect(all[0].status).toBe(UNKNOWN_STATUS_FALLBACK);
    expect(bytes(FUTURE)).toBe(before);
  });

  it('completing a different increment does not rewrite it', async () => {
    const before = bytes(FUTURE);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const closed = await completeIncrement({
      incrementId: OTHER,
      silent: true,
      skipValidation: true,
      skipSync: true,
    });
    // Positive control: the completion really ran and wrote its own increment.
    expect(closed).toBe(true);
    expect(JSON.parse(bytes(OTHER)).status).toBe('completed');
    expect(bytes(FUTURE)).toBe(before);
  });

  it('keeps the status when another repair has to be written back', () => {
    // A missing lastActivity is a real schema repair, so read() does write.
    const raw = JSON.parse(futureBytes());
    delete raw.lastActivity;
    fs.writeFileSync(metaPath(FUTURE), `${JSON.stringify(raw, null, 2)}\n`);

    const metadata = MetadataManager.read(FUTURE, root);
    expect(metadata.status).toBe(UNKNOWN_STATUS_FALLBACK);

    const onDisk = JSON.parse(bytes(FUTURE));
    expect(onDisk.lastActivity).toBe('2026-12-24T06:03:51.359Z'); // the repair landed
    expect(onDisk.status).toBe(FUTURE_STATUS);
    expect(onDisk.fieldFromTheFuture).toEqual({ keep: ['me'] });
  });

  it('keeps the status through incidental writes (touch, type, PR link)', () => {
    MetadataManager.touch(FUTURE);
    expect(JSON.parse(bytes(FUTURE)).status).toBe(FUTURE_STATUS);
    expect(JSON.parse(bytes(FUTURE)).lastActivity).not.toBe('2026-12-24T06:03:51.359Z'); // touch did write

    const metadata = MetadataManager.read(FUTURE, root);
    MetadataManager.write(FUTURE, { ...metadata, priority: 'P2' } as typeof metadata, root);
    const onDisk = JSON.parse(bytes(FUTURE));
    expect(onDisk.priority).toBe('P2');
    expect(onDisk.status).toBe(FUTURE_STATUS);
  });

  it('refuses an explicit transition from a status it cannot judge', () => {
    const before = bytes(FUTURE);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const target of [IncrementStatus.ACTIVE, IncrementStatus.PLANNED, IncrementStatus.COMPLETED]) {
      expect(() => MetadataManager.updateStatus(FUTURE, target, undefined, root)).toThrow(/status_from_the_future/);
    }
    expect(bytes(FUTURE)).toBe(before);
  });

  it('says so once, outside debug mode', () => {
    const warn = vi.fn();
    MetadataManager.setLogger({ log: vi.fn(), warn, error: vi.fn() } as never);
    try {
      MetadataManager.read(FUTURE, root);
      MetadataManager.read(FUTURE, root);
      const mine = warn.mock.calls.filter(([m]) => String(m).includes(FUTURE_STATUS));
      expect(mine).toHaveLength(1);
      expect(String(mine[0][0])).toContain(FUTURE);
    } finally {
      MetadataManager.setLogger(console as never);
    }
  });

  describe('positive controls: known repairs still persist', () => {
    it('migrates a legacy status on disk', () => {
      const raw = JSON.parse(futureBytes());
      raw.status = 'on_hold';
      fs.writeFileSync(metaPath(FUTURE), `${JSON.stringify(raw, null, 2)}\n`);
      expect(MetadataManager.read(FUTURE, root).status).toBe(IncrementStatus.PAUSED);
      expect(JSON.parse(bytes(FUTURE)).status).toBe('paused');
    });

    it('defaults a missing status to planned on disk', () => {
      const raw = JSON.parse(futureBytes());
      delete raw.status;
      fs.writeFileSync(metaPath(FUTURE), `${JSON.stringify(raw, null, 2)}\n`);
      expect(MetadataManager.read(FUTURE, root).status).toBe(IncrementStatus.PLANNED);
      expect(JSON.parse(bytes(FUTURE)).status).toBe('planned');
    });

    it('leaves a known status and its file alone, and still transitions it', () => {
      const before = bytes(OTHER);
      expect(MetadataManager.read(OTHER, root).status).toBe(IncrementStatus.ACTIVE);
      expect(bytes(OTHER)).toBe(before);
      MetadataManager.updateStatus(OTHER, IncrementStatus.PAUSED, 'waiting', root);
      expect(JSON.parse(bytes(OTHER)).status).toBe('paused');
    });

    it('lets a caller set planned over a known status', () => {
      MetadataManager.updateStatus(OTHER, IncrementStatus.PAUSED, 'waiting', root);
      const metadata = MetadataManager.read(OTHER, root);
      MetadataManager.write(OTHER, { ...metadata, status: IncrementStatus.PLANNED }, root);
      expect(JSON.parse(bytes(OTHER)).status).toBe('planned');
    });
  });
});
