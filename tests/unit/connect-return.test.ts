import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// Test & Validate uses a sparse checkout that omits docs-site/static.
const page = 'docs-site/static/connect/return/index.html';
const html = existsSync(page)
  ? readFileSync(page, 'utf8')
  : execFileSync('git', ['show', 'HEAD:' + page], { encoding: 'utf8' });
const script = html.match(/<script>([\s\S]+?)<\/script>/)![1];
const state = 'persi_state=' + 'a'.repeat(64);
const failure = '__clerk_status=failed&__clerk_error_code=oauth_access_denied';

// Execute the shipped inline script without contacting Clerk or opening an OS handler.
function visit(search: string, type = 'navigate', hash = '', storage = new Map<string, string>()) {
  const navigations: string[] = [];
  const replacements: string[] = [];
  const open = { hidden: true, href: 'studio://app/' };
  const title = { textContent: 'Persi sign-in' };
  const elements = { open, title, lead: { textContent: '' } };
  const location = {
    search, hash, pathname: '/connect/return/',
    set href(value: string) { navigations.push(value); },
  };
  runInNewContext(script, {
    URLSearchParams,
    window: {
      location,
      history: { replaceState: (_state: null, _title: string, path: string) => replacements.push(path) },
    },
    document: { getElementById: (id: keyof typeof elements) => elements[id] },
    performance: { getEntriesByType: () => [{ type }] },
    sessionStorage: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) },
  });
  return { navigations, replacements, open, title: title.textContent, lead: elements.lead.textContent };
}

describe('Persi Connect return page', () => {
  it('authorizes exactly the deployed script and sends no referrer', () => {
    const digest = createHash('sha256').update(script).digest('base64');
    expect(html).toContain("script-src 'sha256-" + digest + "';");
    expect(html).toContain('<meta name="referrer" content="no-referrer">');
    expect(html.match(/<script\b/g)).toHaveLength(1);
  });

  it.each([
    failure + '&next=unexpected',
    '__clerk_status=verified&rotating_token_nonce=a&rotating_token_nonce=b',
    '__clerk_status=failed&__clerk_error_code=',
    '__clerk_status=failed&__clerk_status=failed',
    '__clerk_status=failed&rotating_token_nonce=unexpected',
    '__clerk_status=verified',
    'persi_state=short&' + failure,
    'persi_state=&rotating_token_nonce=legacy',
    'unrelated=1',
    'persi_state=short',
    state + '&%70ersi_state=duplicate',
    state + '&return_to=https://example.org',
    state + '&rotating_token_nonce=',
    state + '&rotating_token_nonce=a&rotating_token_nonce=b',
    state + '&__clerk_status=verified',
    state + '&__clerk_status=unknown',
    state + '&__clerk_status=failed&__clerk_error_code=',
    state + '&__clerk_status=failed&__clerk_status=failed',
    state + '&__clerk_error_code=unexpected',
    state + '&' + failure + '&rotating_token_nonce=n',
  ])('scrubs and ignores an invalid return (%s)', (query) => {
    const result = visit('?' + query);
    expect(result.replacements).toEqual(['/connect/return/']);
    expect(result.navigations).toEqual([]);
    expect(result.open.hidden).toBe(true);
    expect(result.lead).toContain('try again');
  });

  it('does not turn a fragment into a legacy bare return', () => {
    expect(visit('', 'navigate', '#unexpected').navigations).toEqual([]);
  });

  it.each([
    // Released clients never send persi_state. Keep the supported Clerk
    // combinations working while the updated app checks its own state.
    ['rotating_token_nonce=abc%2B123%3D&__clerk_status=verified', 'Signed in. Return to Persi'],
    [failure, 'Sign-in did not finish'],
    ['__clerk_status=failed', 'Sign-in did not finish'],
    ['__clerk_status=failed&__clerk_error_code=external_account_not_found', 'Almost done. Return to Persi'],
    [state, 'Return to Persi'],
    [state + '&rotating_token_nonce=abc%2B123%3D', 'Signed in. Return to Persi'],
    ['__clerk_status=verified&rotating_token_nonce=n&' + state, 'Signed in. Return to Persi'],
    [state + '&' + failure, 'Sign-in did not finish'],
    [state + '&__clerk_status=failed', 'Sign-in did not finish'],
    [state + '&__clerk_status=failed&__clerk_error_code=external_account_not_found', 'Almost done. Return to Persi'],
  ])('preserves the exact query on a supported return (%s)', (query, title) => {
    const result = visit('?' + query);
    const target = 'studio://app/?' + query;
    expect(result.navigations).toEqual([target]);
    expect(result.open).toEqual({ hidden: false, href: target });
    expect(result.title).toBe(title);
    expect(result.replacements).toEqual(['/connect/return/']);
  });

  it('keeps HTTPS returns for older clients working without relaunching on refresh', () => {
    expect(visit('?rotating_token_nonce=legacy').navigations).toEqual(['studio://app/?rotating_token_nonce=legacy']);
    expect(visit('').navigations).toEqual(['studio://app/']);
    expect(visit('', 'reload').navigations).toEqual([]);
    expect(visit('', 'back_forward').navigations).toEqual([]);
  });

  it('does not automatically reopen a stripped return in the same tab', () => {
    const storage = new Map<string, string>();
    visit('?' + failure + '&unknown=1', 'navigate', '', storage);
    expect(visit('', 'navigate', '', storage).navigations).toEqual([]);
  });
});
