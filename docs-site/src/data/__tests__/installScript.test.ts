import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {afterEach, describe, expect, it} from 'vitest';

/*
  static/code/install.sh is the one-line install: specwithcode.com/install.sh.
  It is run here against a fake release folder and never reaches the network, the real
  Applications folder or `open`: every case is a dry run or stops before the app is opened.
*/
const script = path.resolve(__dirname, '../../../static/code/install.sh');
const posix = process.platform !== 'win32';
const temps: string[] = [];

function temp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swc-install-test-'));
  temps.push(dir);
  return dir;
}

function run(args: string[], env: Record<string, string>) {
  const empty = temp();
  const result = spawnSync('sh', [script, ...args], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH ?? '',
      HOME: empty,
      TMPDIR: empty,
      SPECWITHCODE_APP_DIRS: path.join(empty, 'no-apps'),
      SPECWITHCODE_RELEASE_BASE_URL: 'https://example.invalid/download',
      ...env,
    },
  });
  return {status: result.status, text: `${result.stdout}${result.stderr}`, home: empty};
}

afterEach(() => {
  for (const dir of temps.splice(0)) fs.rmSync(dir, {recursive: true, force: true});
});

describe.runIf(posix)('specwithcode.com/install.sh', () => {
  it('is valid POSIX shell', () => {
    expect(spawnSync('sh', ['-n', script]).status).toBe(0);
  });

  it('plans the desktop download on an Apple silicon Mac and changes nothing', () => {
    const {status, text, home} = run(['--dry-run'], {SPECWITHCODE_INSTALL_OS: 'Darwin', SPECWITHCODE_INSTALL_ARCH: 'arm64'});
    expect(status).toBe(0);
    expect(text).toContain('Would download https://example.invalid/download/SpecWithCode-arm64.dmg');
    expect(text).toContain('SHA256SUMS');
    expect(text).toContain('the app then installs itself into Applications');
    expect(fs.readdirSync(home)).toEqual([]);
  });

  it('stops on an Intel Mac', () => {
    const {status, text} = run(['--dry-run'], {SPECWITHCODE_INSTALL_OS: 'Darwin', SPECWITHCODE_INSTALL_ARCH: 'x86_64'});
    expect(status).toBe(1);
    expect(text).toContain('Apple silicon only');
  });

  it('only opens a copy that is already installed', () => {
    const apps = temp();
    fs.mkdirSync(path.join(apps, 'SpecWithCode.app'));
    const {status, text} = run(['--dry-run'], {
      SPECWITHCODE_INSTALL_OS: 'Darwin',
      SPECWITHCODE_INSTALL_ARCH: 'arm64',
      SPECWITHCODE_APP_DIRS: `${path.join(apps, 'missing')}:${apps}`,
    });
    expect(status).toBe(0);
    expect(text).toContain(`already installed at ${path.join(apps, 'SpecWithCode.app')}`);
    expect(text).not.toContain('Would download');
  });

  it('refuses a disk image that does not match SHA256SUMS, before mounting it', () => {
    const release = temp();
    fs.writeFileSync(path.join(release, 'SpecWithCode-arm64.dmg'), 'not the real image');
    fs.writeFileSync(path.join(release, 'SHA256SUMS'), `${'0'.repeat(64)}  SpecWithCode-arm64.dmg\n`);
    const {status, text, home} = run([], {
      SPECWITHCODE_INSTALL_OS: 'Darwin',
      SPECWITHCODE_INSTALL_ARCH: 'arm64',
      SPECWITHCODE_RELEASE_BASE_URL: pathToFileURL(release).href,
    });
    expect(status).toBe(1);
    expect(text).toContain("does not match the release's SHA256SUMS");
    expect(text).toContain('Nothing was opened');
    expect(text).not.toContain('Checksum matches');
    // The download folder is removed on failure.
    expect(fs.readdirSync(home)).toEqual([]);
  });

  it('refuses a release whose SHA256SUMS does not list the disk image', () => {
    const release = temp();
    fs.writeFileSync(path.join(release, 'SpecWithCode-arm64.dmg'), 'x');
    fs.writeFileSync(path.join(release, 'SHA256SUMS'), `${'0'.repeat(64)}  other-file\n`);
    const {status, text} = run([], {
      SPECWITHCODE_INSTALL_OS: 'Darwin',
      SPECWITHCODE_INSTALL_ARCH: 'arm64',
      SPECWITHCODE_RELEASE_BASE_URL: pathToFileURL(release).href,
    });
    expect(status).toBe(1);
    expect(text).toContain('does not list SpecWithCode-arm64.dmg');
  });

  it('plans the server installer on Linux', () => {
    const {status, text} = run(['--dry-run'], {SPECWITHCODE_INSTALL_OS: 'Linux', SPECWITHCODE_INSTALL_ARCH: 'x86_64'});
    expect(status).toBe(0);
    expect(text).toContain('Would download https://example.invalid/download/install.sh');
    expect(text).toContain('https://specwithcode.com/download');
  });

  it('runs the release installer on Linux only when its checksum matches, passing options on', () => {
    const release = temp();
    const inner = '#!/bin/bash\necho "inner installer ran with: $*"\n';
    fs.writeFileSync(path.join(release, 'install.sh'), inner);
    const sum = createHash('sha256').update(inner).digest('hex');
    fs.writeFileSync(path.join(release, 'SHA256SUMS'), `${sum}  install.sh\n`);
    const env = {SPECWITHCODE_INSTALL_OS: 'Linux', SPECWITHCODE_INSTALL_ARCH: 'x86_64', SPECWITHCODE_RELEASE_BASE_URL: pathToFileURL(release).href};
    const good = run(['--no-service'], env);
    expect(good.status).toBe(0);
    expect(good.text).toContain('inner installer ran with: --no-service');

    fs.writeFileSync(path.join(release, 'install.sh'), `${inner}echo tampered\n`);
    const bad = run([], env);
    expect(bad.status).toBe(1);
    expect(bad.text).not.toContain('inner installer ran');
  });

  it('points Windows and other systems at the download page', () => {
    const {status, text} = run([], {SPECWITHCODE_INSTALL_OS: 'MINGW64_NT', SPECWITHCODE_INSTALL_ARCH: 'x86_64'});
    expect(status).toBe(1);
    expect(text).toContain('https://specwithcode.com/download');
  });

  it('accepts only an https release mirror', () => {
    const {status, text} = run(['--dry-run'], {SPECWITHCODE_INSTALL_OS: 'Darwin', SPECWITHCODE_INSTALL_ARCH: 'arm64', SPECWITHCODE_RELEASE_BASE_URL: 'http://example.invalid'});
    expect(status).toBe(1);
    expect(text).toContain('must start with https://');
  });
});
