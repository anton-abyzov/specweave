import {describe, expect, it} from 'vitest';
import {MEDIA_ORIGIN, mediaUrl} from '../media';
// @ts-expect-error plain ESM helper shared with the Node verifiers
import * as node from '../../../scripts/media.mjs';

describe('mediaUrl', () => {
  it('serves rendered videos from R2 and leaves everything else on the site', () => {
    expect(mediaUrl('/video/tutorials/start-specwithcode.mp4')).toBe('https://media.spec-weave.com/video/tutorials/start-specwithcode.mp4');
    expect(mediaUrl('/video/tutorials/start-specwithcode.vtt')).toBe('/video/tutorials/start-specwithcode.vtt');
    expect(mediaUrl('/video/tutorials/start-specwithcode.jpg')).toBe('/video/tutorials/start-specwithcode.jpg');
    expect(mediaUrl('https://example.com/a.mp4')).toBe('https://example.com/a.mp4');
  });

  it('matches the Node helper the verifiers and publish script use', () => {
    expect(node.MEDIA_ORIGIN).toBe(MEDIA_ORIGIN);
    for (const p of ['/video/a.mp4', '/video/a.webm', '/img/a.png', '/video/a.vtt']) expect(node.mediaUrl(p)).toBe(mediaUrl(p));
  });
});
