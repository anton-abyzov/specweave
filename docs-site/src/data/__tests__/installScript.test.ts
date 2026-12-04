import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {afterEach, describe, expect, it} from 'vitest';

/*
  static/code/install.sh is the one-line install: specwithcode.com/install.sh.
  It is run here in its test mode against a fake release folder and never reaches the network or
  the real Applications folder. `open`, `codesign` and `gpg` are stand-ins on PATH where a case
  gets that far, so the script's own decisions are tested, not Apple's or GnuPG's.
*/
const releaseKey = 'B10CBBD0F4893ACD3FF6F256563A3A098EE4C0D7';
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
      SPECWITHCODE_INSTALL_TEST: '1',
      SPECWITHCODE_APP_DIRS: path.join(empty, 'no-apps'),
      SPECWITHCODE_RELEASE_BASE_URL: 'https://example.invalid/download',
      ...env,
    },
  });
  return {status: result.status, text: `${result.stdout}${result.stderr}`, home: empty};
}

/** A folder of stand-in commands to put first on PATH. */
function stubs(commands: Record<string, string>): string {
  const dir = temp();
  for (const [name, body] of Object.entries(commands)) {
    fs.writeFileSync(path.join(dir, name), `#!/bin/sh\n${body}\n`, {mode: 0o755});
  }
  return `${dir}:${process.env.PATH ?? ''}`;
}

const fakeGpg = `case " $* " in
  *" --import "*) exit 0 ;;
  *" --fingerprint "*) printf 'pub:-:255:22:563A3A098EE4C0D7:0:::-:::scESC:\\nfpr:::::::::%s:\\n' "$FAKE_GPG_FPR" ;;
  *" --verify "*) [ "$FAKE_GPG_VALID" = 1 ] && echo "[GNUPG:] VALIDSIG $FAKE_GPG_FPR 2026-12-04" ;;
esac
exit 0`;

function linuxRelease(inner: string): string {
  const release = temp();
  fs.writeFileSync(path.join(release, 'install.sh'), inner);
  const sum = createHash('sha256').update(inner).digest('hex');
  fs.writeFileSync(path.join(release, 'SHA256SUMS'), `${sum}  install.sh\n`);
  fs.writeFileSync(path.join(release, 'SHA256SUMS.asc'), 'signature');
  fs.writeFileSync(path.join(release, 'specwithcode-release-key.asc'), 'key');
  return release;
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
    const inner = '#!/bin/bash\necho "inner installer ran with: $*"\n';
    const release = linuxRelease(inner);
    const env = {
      SPECWITHCODE_INSTALL_OS: 'Linux',
      SPECWITHCODE_INSTALL_ARCH: 'x86_64',
      SPECWITHCODE_RELEASE_BASE_URL: pathToFileURL(release).href,
      PATH: stubs({gpg: fakeGpg}),
      FAKE_GPG_FPR: releaseKey,
      FAKE_GPG_VALID: '1',
    };
    const good = run(['--no-service'], env);
    expect(good.status).toBe(0);
    expect(good.text).toContain('inner installer ran with: --no-service');

    fs.writeFileSync(path.join(release, 'install.sh'), `${inner}echo tampered\n`);
    const bad = run([], env);
    expect(bad.status).toBe(1);
    expect(bad.text).not.toContain('inner installer ran');
  });

  it('runs nothing on Linux when SHA256SUMS is not signed by the pinned release key', () => {
    const release = linuxRelease('#!/bin/bash\necho "inner installer ran"\n');
    const env = {
      SPECWITHCODE_INSTALL_OS: 'Linux',
      SPECWITHCODE_INSTALL_ARCH: 'x86_64',
      SPECWITHCODE_RELEASE_BASE_URL: pathToFileURL(release).href,
      PATH: stubs({gpg: fakeGpg}),
    };
    const otherKey = run([], {...env, FAKE_GPG_FPR: 'A'.repeat(40), FAKE_GPG_VALID: '1'});
    expect(otherKey.status).toBe(1);
    expect(otherKey.text).toContain("the release key is not SpecWithCode's");
    expect(otherKey.text).not.toContain('inner installer ran');

    const badSignature = run([], {...env, FAKE_GPG_FPR: releaseKey, FAKE_GPG_VALID: '0'});
    expect(badSignature.status).toBe(1);
    expect(badSignature.text).toContain("not signed by SpecWithCode's release key");
    expect(badSignature.text).not.toContain('inner installer ran');

    fs.rmSync(path.join(release, 'SHA256SUMS.asc'));
    const noSignature = run([], {...env, FAKE_GPG_FPR: releaseKey, FAKE_GPG_VALID: '1'});
    expect(noSignature.status).toBe(1);
    expect(noSignature.text).not.toContain('inner installer ran');
  });

  it('opens an installed copy only when it is signed by the SpecWithCode team', () => {
    const apps = temp();
    const app = path.join(apps, 'SpecWithCode.app');
    fs.mkdirSync(app);
    const opened = path.join(temp(), 'opened');
    const codesign = `case "$1" in
  --verify) exit 0 ;;
  -dv) printf 'Identifier=%s\\nTeamIdentifier=%s\\n' "\${FAKE_BUNDLE:-com.specweave.studio}" "$FAKE_TEAM" >&2 ;;
esac`;
    const env = {
      SPECWITHCODE_INSTALL_OS: 'Darwin',
      SPECWITHCODE_INSTALL_ARCH: 'arm64',
      SPECWITHCODE_APP_DIRS: apps,
      PATH: stubs({codesign, open: `echo "$1" > "${opened}"`}),
    };
    const other = run([], {...env, FAKE_TEAM: 'SOMEONEELSE'});
    expect(other.status).toBe(1);
    expect(other.text).toContain('Nothing was opened');
    expect(fs.existsSync(opened)).toBe(false);

    const otherApp = run([], {...env, FAKE_TEAM: 'NMCB2JZ7QG', FAKE_BUNDLE: 'com.example.other'});
    expect(otherApp.status).toBe(1);
    expect(fs.existsSync(opened)).toBe(false);

    const ours = run([], {...env, FAKE_TEAM: 'NMCB2JZ7QG'});
    expect(ours.status).toBe(0);
    expect(fs.readFileSync(opened, 'utf8').trim()).toBe(app);

    const failing = run([], {...env, FAKE_TEAM: 'NMCB2JZ7QG', PATH: stubs({codesign, open: 'exit 1'})});
    expect(failing.status).toBe(1);
    expect(failing.text).toContain('could not open');
  });

  it('ignores the test settings outside test mode', () => {
    const release = linuxRelease('#!/bin/bash\necho "inner installer ran"\n');
    const {status, text} = run([], {
      SPECWITHCODE_INSTALL_TEST: '',
      SPECWITHCODE_INSTALL_OS: 'Linux',
      SPECWITHCODE_RELEASE_BASE_URL: pathToFileURL(release).href,
    });
    expect(status).toBe(1);
    expect(text).toContain('must start with https://');
    expect(text).not.toContain('inner installer ran');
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
