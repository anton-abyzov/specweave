import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyManifest, verifyDocs, verifyGallery} from './verify-tutorials.mjs';
const base = new URL('./manifest.json', import.meta.url);
function fixture(fn) {
  const root = mkdtempSync(join(tmpdir(), '0888-tutorial-validation-'));
  try {
    const planned = JSON.parse(readFileSync(base)); planned.status = 'planned';
    for (const tutorial of planned.tutorials) tutorial.media = null;
    writeFileSync(join(root, 'manifest.json'), JSON.stringify(planned)); fn(root);
  } finally {rmSync(root, {recursive: true, force: true});}
}
test('planned content validates without pretending to be release-ready', () => fixture(root => {
  assert.equal(verifyManifest(root).status, 'planned');
  assert.throws(() => verifyManifest(root, {release: true}), /not release-ready/);
}));
test('ready status requires real hashed media, not a missing recording', () => fixture(root => {
  const m = JSON.parse(readFileSync(join(root, 'manifest.json'))); m.status = 'ready';
  writeFileSync(join(root, 'manifest.json'), JSON.stringify(m));
  assert.throws(() => verifyManifest(root, {release: true}), /asset needs SHA256/);
}));
test('planned tutorials cannot advertise fabricated output', () => fixture(root => {
  const m = JSON.parse(readFileSync(join(root, 'manifest.json')));
  m.tutorials[0].media = {video: {file: 'does-not-exist.mp4'}};
  writeFileSync(join(root, 'manifest.json'), JSON.stringify(m));
  assert.throws(() => verifyManifest(root), /must not imply finished/);
}));
function readyFixture(root) {
  const m = JSON.parse(readFileSync(base));
  const save = (file, content) => {
    writeFileSync(join(root, file), content);
    return {file, sha256: createHash('sha256').update(content).digest('hex')};
  };
  m.status = 'ready';
  for (const t of m.tutorials) {
    const video = save(`${t.id}.mp4`, 'synthetic contract fixture, not a video');
    t.media = {video, poster: save(`${t.id}.jpg`, 'synthetic poster'),
      captions: save(`${t.id}.vtt`, 'WEBVTT\n\n00:00.000 --> 00:01.000\nFixture\n'),
      receipt: save(`${t.id}.json`, JSON.stringify({syntheticDataOnly: true, headless: true,
        actualApplication: true, acceptancePassed: true, privacyReviewed: true, version: '0.2.0',
        sourceCommit: 'a'.repeat(40), buildSha256:'b'.repeat(64), providerTurnsStartedByRecorder:0,
        recordedAt: '2026-10-09T00:00:00Z',
        videoSha256: video.sha256, visualReviewPassed: true, captionsReviewed: true}))};
  }
  writeFileSync(join(root, 'manifest.json'), JSON.stringify(m));
  return m;
}
test('contract-valid receipts do not bypass real video probing', () => fixture(root => {
  readyFixture(root);
  assert.equal(verifyManifest(root, {release: true, probe: false}).status, 'ready');
  assert.throws(() => verifyManifest(root, {release: true}), /ffprobe/);
}));
test('different runtime sources and builds cannot be combined into one release tutorial series', () => fixture(root => {
  for (const patch of [{sourceCommit:'d'.repeat(40)}, {buildSha256:'e'.repeat(64)}, {providerTurnsStartedByRecorder:1}]) {
    const m = readyFixture(root), entry = m.tutorials[1].media.receipt;
    const content = JSON.stringify({...JSON.parse(readFileSync(join(root, entry.file))), ...patch});
    writeFileSync(join(root, entry.file), content); entry.sha256 = createHash('sha256').update(content).digest('hex');
    writeFileSync(join(root, 'manifest.json'), JSON.stringify(m));
    assert.throws(() => verifyManifest(root, {release:true, probe:false}), /same release source|same accepted build|must not start inference/);
  }
}));
test('rejects changed assets and symlink escape even if metadata claims readiness', () => fixture(root => {
  const m = readyFixture(root), video = m.tutorials[0].media.video;
  writeFileSync(join(root, video.file), 'changed');
  assert.throws(() => verifyManifest(root, {release: true, probe: false}), /hash mismatch/);
  rmSync(join(root, video.file));
  symlinkSync(new URL('./manifest.json', import.meta.url), join(root, video.file));
  assert.throws(() => verifyManifest(root, {release: true, probe: false}), /escapes media/);
}));
test('the manifest cannot drop a verified walkthrough', () => fixture(root => {
  const m = readyFixture(root); m.tutorials.pop();
  writeFileSync(join(root, 'manifest.json'), JSON.stringify(m));
  assert.throws(() => verifyManifest(root, {release: true, probe: false}));
}));

test('a guide must embed its walkthrough with captions', () => fixture(root => {
  const m = readyFixture(root), pages = [...new Set([...m.tutorials.map(t => t.guide), 'guides/claude-code-projects.md'])];
  const write = (page, videos) => {
    const file = join(root, 'docs', page); mkdirSync(dirname(file), {recursive: true});
    writeFileSync(file, `---\ntitle: ${page}\ndescription: Fixture metadata\n---\n# Guide\n${videos}\n`);
  };
  const embeds = page => m.tutorials.filter(t => t.guide === page).map(t => `<video src="${t.media.video.file}"><track src="${t.media.captions.file}"/></video>`).join('\n');
  for (const page of pages) write(page, embeds(page));
  writeFileSync(join(root, 'sidebars.ts'), pages.map(page => `id: '${page.replace(/\.md$/, '')}'`).join('\n'));
  assert.equal(verifyDocs(root, m), pages.length);
  write(m.tutorials[0].guide, '');
  assert.throws(() => verifyDocs(root, m), /verified video not embedded/);
}));

const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const realGallery = () => JSON.parse(readFileSync(join(siteRoot, 'src/data/tutorials.json'), 'utf8'));
const realManifest = () => JSON.parse(readFileSync(base, 'utf8'));
function galleryFixture(mutate, fn) {
  const root = mkdtempSync(join(tmpdir(), '0895-gallery-validation-'));
  try {
    mkdirSync(join(root, 'src/data'), {recursive: true});
    symlinkSync(join(siteRoot, 'static'), join(root, 'static'));
    const gallery = realGallery(); mutate(gallery);
    writeFileSync(join(root, 'src/data/tutorials.json'), JSON.stringify(gallery));
    fn(root);
  } finally {rmSync(root, {recursive: true, force: true});}
}
const bySlug = (g, slug) => g.tutorials.find(t => t.slug === slug);
test('the /tutorials catalogue lists every verified tutorial with first-party media, captions and chapters', () => {
  assert.equal(verifyGallery(siteRoot, realManifest(), {probe: false}), realGallery().tutorials.length);
});
test('upcoming agent tutorials cannot advertise media they do not have', () => {
  for (const [key, value] of [['src', '/video/studio-tutorial.mp4'], ['durationSeconds', 90], ['captionsVtt', '/video/studio-tutorial.vtt']]) {
    galleryFixture(g => {bySlug(g, 'persi-cursor')[key] = value;}, root =>
      assert.throws(() => verifyGallery(root, realManifest(), {probe: false}), /must not imply finished media/));
  }
  galleryFixture(g => {bySlug(g, 'persi-cursor').chapters = [{start: 0, title: 'Intro'}];}, root =>
    assert.throws(() => verifyGallery(root, realManifest(), {probe: false}), /must not list chapters/));
});
test('every required agent keeps a planned or published tutorial', () => galleryFixture(
  g => {g.tutorials = g.tutorials.filter(t => t.agent !== 'opencode');},
  root => assert.throws(() => verifyGallery(root, realManifest(), {probe: false}), /missing the opencode tutorial/)));
test('published gallery videos must be first-party, captioned and chaptered', () => {
  const cases = [
    [g => {bySlug(g, 'start-persi').src = 'https://postiz.easychamp.com/uploads/x.mp4';}, /first-party site path/],
    [g => {bySlug(g, 'start-persi').captionsVtt = null;}, /first-party site path/],
    [g => {bySlug(g, 'start-persi').src = '/video/missing.mp4';}, /ENOENT|no such file|not published/],
    [g => {bySlug(g, 'start-persi').chapters.reverse();}, /first chapter starts at 0|chapters must ascend/],
    [g => {bySlug(g, 'start-persi').chapters.push({start: 500, title: 'Late'});}, /chapter beyond the video/],
    [g => {bySlug(g, 'memory-and-usage').agentsShown = ['codex'];}, /only a multi-agent tutorial/],
    [g => {bySlug(g, 'start-persi').publishedAt = '2026-10-10';}, /first public time with a zone/],
    [g => {bySlug(g, 'start-persi').publishedAt = '2026-10-10T05:08:31';}, /first public time with a zone/],
    [g => {bySlug(g, 'start-persi').publishedAt = '2099-01-01T00:00:00Z';}, /first public time with a zone/],
  ];
  for (const [mutate, error] of cases) {
    galleryFixture(mutate, root => assert.throws(() => verifyGallery(root, realManifest(), {probe: false}), error));
  }
});
test('the gallery cannot drop or swap a verified tutorial', () => {
  galleryFixture(g => {g.tutorials = g.tutorials.filter(t => t.slug !== 'plans-and-routines');}, root =>
    assert.throws(() => verifyGallery(root, realManifest(), {probe: false}), /missing from the gallery: plans-and-routines/));
  galleryFixture(g => {bySlug(g, 'memory-and-usage').src = '/video/studio-projects/plans-and-routines.mp4';}, root =>
    assert.throws(() => verifyGallery(root, realManifest(), {probe: false}), /must be the verified file/));
});
test('gallery durations are checked against the real video files', () => galleryFixture(
  g => {bySlug(g, 'memory-and-usage').durationSeconds = 120;},
  root => assert.throws(() => verifyGallery(root, realManifest()), /disagrees with the file/)));
