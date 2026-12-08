import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import config from '../../docusaurus.config';

describe('docusaurus.config.ts (AC-US7-03)', () => {
  const configContent = readFileSync(
    join(process.cwd(), 'docusaurus.config.ts'),
    'utf-8',
  );

  it('keeps structured data while leaving analytics injection to the production edge', () => {
    const tags = config.headTags ?? [];
    const scripts = tags.filter(tag => tag.tagName === 'script');
    expect(scripts.filter(tag => /cloudflareinsights\.com/.test(String(tag.attributes?.src ?? '')))).toHaveLength(0);
    const structuredData = scripts.filter(tag => tag.attributes?.type === 'application/ld+json');
    expect(structuredData.length).toBeGreaterThan(0);
    expect(structuredData.map(tag => JSON.parse(tag.innerHTML ?? '{}')['@type'])).toContain('Organization');
  });

  it('sends specwithcode.com/pricing (forwarded to /code/pricing) to the pricing page', () => {
    const entry = config.plugins?.find(plugin => Array.isArray(plugin) && plugin[0] === '@docusaurus/plugin-client-redirects') as [string, {redirects: {from: string | string[]; to: string}[]}] | undefined;
    const redirect = entry?.[1].redirects.find(r => ([] as string[]).concat(r.from).includes('/code/pricing'));
    expect(redirect?.to).toBe('/pricing');
  });

  it('never promises unlimited Connect machines', () => {
    for (const file of ['src/pages/index.tsx', 'src/pages/pricing.tsx', 'src/components/ecosystem/StudioSections.tsx', 'docs/studio/connect.md', 'docs/enterprise/index.md']) {
      const text = readFileSync(join(process.cwd(), file), 'utf-8');
      expect(text).not.toMatch(/unlimited (on Pro|Connect|machines)|Pro[^\n]{0,40}unlimited/i);
      expect(text).not.toMatch(/Connect[^\n]*\|\s*Unlimited\s*\||Pro \(waitlist\) \| Unlimited/);
    }
  });

  it('protects rendered documentation examples from Cloudflare email rewriting', () => {
    const factory = config.plugins?.find(plugin => typeof plugin === 'function' && plugin.name === 'preserveDocumentationExamples');
    expect(typeof factory).toBe('function');
    const plugin = (factory as () => { injectHtmlTags: () => { preBodyTags: string[]; postBodyTags: string[] } })();
    expect(plugin.injectHtmlTags()).toEqual({
      preBodyTags: ['<!--email_off-->'],
      postBodyTags: ['<!--/email_off-->'],
    });
  });

  it('sets onBrokenLinks to throw', () => {
    // Verify the config has onBrokenLinks set to 'throw' (not 'warn' or 'log')
    expect(configContent).toMatch(/onBrokenLinks:\s*['"]throw['"]/);
  });

  it('does not use warn for onBrokenLinks', () => {
    expect(configContent).not.toMatch(/onBrokenLinks:\s*['"]warn['"]/);
  });

  it('ships the eight SpecWithCode app languages with a locale switcher', () => {
    expect(config.i18n.defaultLocale).toBe('en');
    expect(config.i18n.locales).toEqual(['en', 'de', 'es', 'fr', 'ja', 'ko', 'pt-BR', 'ru', 'zh-CN']);
    for (const locale of config.i18n.locales) {
      expect(config.i18n.localeConfigs?.[locale]?.htmlLang).toBe(locale);
    }
    const items = (config.themeConfig as {navbar: {items: {type?: string}[]}}).navbar.items;
    expect(items.some(item => item.type === 'localeDropdown')).toBe(true);
  });
});
