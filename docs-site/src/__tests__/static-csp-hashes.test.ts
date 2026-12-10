import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

// Static pages with a hash-based CSP run their inline script only while the hash matches its exact text.
const PAGES = ['static/connect/return/index.html'];

describe('static page CSP hashes', () => {
  for (const page of PAGES) {
    it(`${page} allows its own inline script`, () => {
      const html = fs.readFileSync(path.resolve(__dirname, '..', '..', page), 'utf8');
      const allowed = [...html.matchAll(/'(sha256-[A-Za-z0-9+/=]+)'/g)].map((m) => m[1]);
      const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      expect(scripts.length).toBeGreaterThan(0);
      for (const body of scripts) {
        const hash = `sha256-${crypto.createHash('sha256').update(body, 'utf8').digest('base64')}`;
        expect(allowed).toContain(hash);
      }
    });
  }
});
