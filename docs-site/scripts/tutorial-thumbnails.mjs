#!/usr/bin/env node
/**
 * Cuts each guide's card thumbnail from its own recording: one frame at the key moment,
 * cropped to the app UI, written to static/video/tutorials/thumbs/<slug>.jpg (1280x720).
 * Frames and crop rectangles live in tutorial-thumbnails.crops.json.
 *
 *   node scripts/tutorial-thumbnails.mjs [slug ...]
 *
 * Needs ffmpeg on PATH (or FFMPEG=/path/to/ffmpeg). Reads the hosted MP4 from media.spec-weave.com.
 */
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mediaUrl} from './media.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const {size: [width, height], crops} = JSON.parse(readFileSync(resolve(root, 'scripts/tutorial-thumbnails.crops.json'), 'utf8'));
const {tutorials} = JSON.parse(readFileSync(resolve(root, 'src/data/tutorials.json'), 'utf8'));
const only = new Set(process.argv.slice(2));
const ffmpeg = process.env.FFMPEG || 'ffmpeg';

for (const t of tutorials) {
  if (only.size && !only.has(t.slug)) continue;
  const c = crops[t.slug];
  if (!c) throw new Error(`${t.slug}: no crop in tutorial-thumbnails.crops.json`);
  const out = resolve(root, 'static', t.video.thumbnail.slice(1));
  mkdirSync(dirname(out), {recursive: true});
  execFileSync(ffmpeg, [
    '-nostdin', '-y', '-loglevel', 'error', '-ss', String(c.at), '-i', mediaUrl(t.video.src), '-frames:v', '1',
    '-vf', `crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${width}:${height}:flags=lanczos,unsharp=3:3:0.4`, '-q:v', '3', out,
  ], {stdio: 'inherit'});
  console.log(`${t.slug}: ${t.video.thumbnail}`);
}
