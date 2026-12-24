import { it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { acCommand } from '../../../src/cli/commands/ac.js';
import { foldLedgerFile, ledgerPath, LIVE_PROOF_FIELDS } from '../../../src/core/tasks/ledger.js';

it('requires every field, an actual live AC and a device receipt contained in the increment', async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-prove-'));
  try {
    const dir = path.join(cwd, '.specweave/increments/0001-live');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(cwd, '.specweave/config.json'), '{}');
    fs.writeFileSync(path.join(dir, 'metadata.json'), '{"status":"active"}');
    fs.writeFileSync(path.join(dir, 'spec.md'), '- AC-01 [live]: Unlock\n- AC-02: Ordinary');
    fs.mkdirSync(path.join(dir, 'reports'));
    fs.writeFileSync(path.join(dir, 'reports/device.json'), '{"unlocked":true}');
    fs.symlinkSync(path.join(cwd, '.specweave/config.json'), path.join(dir, 'escape.json'));
    const opts = { cwd, observedBy: 'Pat', observedAt: '2026-12-24', devices: 'a,b', evidence: 'reports\\device.json', words: 'It unlocked' };
    for (const key of LIVE_PROOF_FIELDS) {
      expect(await acCommand('prove', '0001', 'AC-01', { ...opts, [key]: ' ' })).not.toBe(0);
    }
    for (const evidence of ['../../config.json', 'escape.json', 'spec.md', '.', 'missing.png']) {
      expect(await acCommand('prove', '0001', 'AC-01', { ...opts, evidence })).not.toBe(0);
    }
    expect(await acCommand('prove', '0001', 'AC-02', opts)).not.toBe(0);
    expect(fs.existsSync(ledgerPath(dir))).toBe(false);
    expect(await acCommand('prove', '0001', 'AC-01', opts)).toBe(0);
    expect(foldLedgerFile(ledgerPath(dir)).liveProofs?.[0]).toMatchObject({ e: 'live-proof', evidence: 'reports/device.json', words: opts.words, devices: opts.devices });
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});
