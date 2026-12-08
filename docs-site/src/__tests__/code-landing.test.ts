import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

// Guardrails for the SpecWithCode landing page (/code, specwithcode.com): claims stay
// within what was tested, screenshots stay real, and brand rules hold.
describe('SpecWithCode landing page', () => {
  const page = read('pages/code.tsx');
  // Visible copy only: the header comment records test notes and is allowed to name what not to claim.
  const start = page.indexOf('const SITE');
  const copy = page.slice(start);

  it('finds the visible copy to check', () => {
    expect(start).toBeGreaterThan(-1);
  });

  it('never promises a fixed savings multiplier', () => {
    expect(copy).not.toMatch(/\b\d+\s*[x×]\s*(cheaper|less|savings?)/i);
    expect(copy).not.toMatch(/(cheaper|save)[^.]{0,30}\b\d+\s*[x×]/i);
  });

  it('keeps the cloud-provider qualification on the page', () => {
    expect(page).toMatch(/Cloud models still receive prompts and relevant context/);
  });

  it('uses only published, real captures for screenshots', () => {
    const imgs = [...copy.matchAll(/\/img\/studio\/([\w.-]+\.(?:webp|png))/g)].map(m => m[1]);
    for (const img of imgs) expect(fs.existsSync(path.resolve(__dirname, '../../static/img/studio', img))).toBe(true);
  });

  it('says open source under MIT, never source available', () => {
    expect(copy).toMatch(/open source \(MIT\)/i);
    expect(copy).not.toMatch(/source available/i);
    expect(copy).not.toMatch(/built on T3|T3 Code/i);
  });

  it('asks for a GitHub star once, in the closing section', () => {
    expect(copy.match(/Star on GitHub/g)).toHaveLength(1);
    expect(copy).toContain('https://img.shields.io/github/stars/anton-abyzov/specwithcode?style=flat&label=SpecWithCode');
    expect(copy).not.toContain('img.shields.io/github/stars/anton-abyzov/specweave?');
  });

  it('never implies token resale or free Claude Code', () => {
    expect(copy).toMatch(/never resells tokens/);
    expect(copy).not.toMatch(/free Claude( Code)?\b/i);
  });

  it('names the test switch and version wherever it claims a Claude Code to Codex handoff', () => {
    // Retested on 1.0.191 on 4 November 2026, with the Claude limit simulated by the test switch.
    expect(copy).toMatch(/Claude Code nears its limit, Codex picks up the same thread/);
    expect(copy).toMatch(/Codex \(SpecWithCode 1\.0\.191\)[^']*test switch|test switch[^']*Codex \(SpecWithCode 1\.0\.191\)/);
    expect(copy).not.toMatch(/uses them first/);
  });

  it('marks the handoff capture as a test-switch limit, not a real one', () => {
    expect(copy).not.toMatch(/Claude( Code)? hit its (usage )?limit/i);
    expect(copy).toMatch(/test switch/);
  });

  it('shows a provider logo that exists for each provider it names', () => {
    for (const mark of ['claude', 'openai', 'deepseek']) {
      expect(fs.existsSync(path.resolve(__dirname, '../../static/img/studio/providers', `${mark}.svg`))).toBe(true);
      expect(copy).toMatch(new RegExp(`marks\\.${mark}`));
    }
  });

  it('draws only tested handoffs in the hero diagram', () => {
    const stage = read('components/code/FlowStage.tsx');
    const scenes = stage.slice(stage.indexOf('const SCENES'), stage.indexOf('const ease'));
    // Handoffs: Claude Code to Codex Free in the free scene only; subscriptions route new tasks.
    const free = scenes.slice(scenes.indexOf('free:'), scenes.indexOf('subs:'));
    const subs = scenes.slice(scenes.indexOf('subs:'));
    expect(free.match(/then: \{/g)?.length).toBe(1);
    expect(free).toMatch(/mark: 'claude'[^\n]*\n[^\n]*\n\s*then: \{mark: 'openai'[^}]*plan: 'Free ChatGPT account'/);
    expect(subs).not.toMatch(/then: \{/);
    expect(subs).not.toMatch(/deepseek|DeepSeek/);
    expect(subs).toMatch(/routed: \{task: '[^']+', to: 'copilot'/);
    // One free Codex account: no thread starts on a second free account.
    expect(free.match(/plan: 'Free ChatGPT account'/g)?.length).toBe(1);
    // No dated "real run" labels on an illustration.
    expect(stage.slice(stage.indexOf('export type Flow'))).not.toMatch(/real (run|capture)/i);
  });

  it('keeps the hero flow running under reduced motion', () => {
    // The scene clock and the beaded connectors are the explanation; only decorative motion may stop.
    const stage = read('components/code/FlowStage.tsx');
    expect(stage).not.toMatch(/matchMedia/);
    const css = read('components/code/FlowStage.module.css');
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const flowing of ['.chat::after', '.threads::before', '.threads li::before', '.threadBusy::after', '.segDot', '.spin']) {
      expect(reduced).not.toMatch(new RegExp(`${flowing.replace(/[.:]/g, '\\$&')}[^{]*\{[^}]*animation: none`));
    }
  });

  it('links the Chrome extension from the hero, by its one shared URL', () => {
    expect(page).toMatch(/import \{CHROME_EXTENSION_URL\} from '\.\.\/components\/home\/chrome'/);
    expect(page).toMatch(/href=\{CHROME_EXTENSION_URL\} target="_blank" rel="noopener"/);
    expect(page).not.toMatch(/chromewebstore\.google\.com/);
  });

  it('shows the phone apps as coming soon until a real store URL is set', () => {
    const data = read('data/specwithcodeMobile.ts');
    const stores = read('components/code/MobileStores.tsx');
    // The only store links are the ones in the data file, and a null URL renders a card that is not a link.
    expect(stores).not.toMatch(/apps\.apple\.com|play\.google\.com/);
    expect(stores).toMatch(/s\.url\s*\n?\s*\?\s*<a /);
    expect(stores).toMatch(/aria-disabled="true"/);
    for (const m of data.matchAll(/url: '([^']+)'/g)) expect(m[1]).toMatch(/^https:\/\/(apps\.apple\.com|play\.google\.com)\//);
    expect(page).toMatch(/<MobileStores placement="download"/);
  });

  it('has a translation entry for every piece of hero diagram copy', () => {
    const stage = read('components/code/FlowStage.tsx');
    const scenes = stage.slice(stage.indexOf('const SCENES'), stage.indexOf('const ease'));
    const copy = stage.slice(stage.indexOf('function flowCopy'), stage.indexOf('function useFlowText'));
    const keys = new Set([...copy.matchAll(/^\s*'([^']+)': translate\(/gm)].map(m => m[1]));
    // Plan names that are product names stay as written.
    const brands = new Set(['Claude Max', 'Claude Max · Opus 5.5', 'ChatGPT Pro', 'Copilot Free', 'Copilot Pro+']);
    const texts = [
      ...[...scenes.matchAll(/\b(?:task|plan|goal|result|atLimit): '([^']+)'/g)].map(m => m[1]),
      ...[...scenes.matchAll(/steps: \[([^\]]+)\]/g)].flatMap(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1])),
    ];
    expect(texts.length).toBeGreaterThan(30);
    const missing = texts.filter(text => !keys.has(text) && !brands.has(text));
    expect(missing).toEqual([]);
  });

  it('never compares SpecWithCode with T3 Code or calls it a fork', () => {
    expect(copy).not.toMatch(/T3 Code|t3code/i);
    expect(copy).not.toMatch(/\bfork(ed)? of\b/i);
  });

  it('redirects /studio to the canonical /code page', () => {
    expect(read('../docusaurus.config.ts')).toMatch(/\{from: \['\/studio'\], to: '\/code'\}/);
  });

  it('shows the verified 30-day Built with itself numbers and links the specs', () => {
    const band = read('components/code/BuiltWithItself.tsx');
    for (const src of [band, copy]) expect(src).not.toMatch(/\b367\b|\b2,473\b/);
    for (const n of ["format(632)", "format(2635)", "format(1033)}+", '9 October to 6 December 2026']) expect(band).toContain(n);
    expect(band).toContain("'https://github.com/anton-abyzov/specweave-umb/tree/main/.specweave/increments'");
    expect(band).toMatch(/The 1,033 is a floor/);
    expect(copy).toMatch(/632 specs and got 2,635 merged pull requests, at least 1,033/);
    expect(copy).toMatch(/to: SPECS_URL, link: translate\(\{id: 'code.more.builtWithItself.link', message: 'See the specs'/);
    expect(copy).toMatch(/href=\{SPECWITHCODE_REPO_URL\}><Translate id="code.more.builtWithItself.sourceLink"/);
    for (const src of [band, copy]) expect(src.match(/message: '[^']*'/g)?.join('') ?? '').not.toContain('\u2014');
  });

  it('carries the Built with itself strings in every locale', () => {
    const keys = ['builtWithItself.stat.specs', 'builtWithItself.stat.prs', 'builtWithItself.stat.threadLinked', 'builtWithItself.statsSource', 'builtWithItself.specsLink', 'code.more.builtWithItself.body', 'code.more.builtWithItself.sourceLink', 'code.more.builtWithItself.link', 'home.builtWith.specwithcode'];
    for (const loc of ['de', 'es', 'fr', 'ja', 'ko', 'pt-BR', 'ru', 'zh-CN']) {
      const msgs = JSON.parse(read(`../i18n/${loc}/code.json`));
      for (const k of keys) expect(msgs[k]?.message, `${loc} ${k}`).toBeTruthy();
      expect(msgs['code.more.builtWithItself.body'].message).toContain('{link}');
      expect(msgs['code.more.builtWithItself.body'].message).toMatch(/1[,.\u00a0\u202f ]?033/);
      expect(msgs['builtWithItself.stat.threads'], loc).toBeUndefined();
      expect(JSON.stringify(msgs)).not.toMatch(/\b367 /);
    }
  });

  it('keeps the benefit rows inside what the app does', () => {
    const files = ['Benefits.tsx', 'visuals.tsx', 'parts.tsx'].map(f => read(`components/code/benefits/${f}`));
    const all = files.join('\n');
    expect(all).not.toMatch(/T3 Code|t3code|\bfork(ed)? of\b/i);
    expect(all).not.toMatch(/free Claude|full history|whole history/i);
    expect(all.match(/(message: '[^']*'|>[^<>{}]+<\/Translate>)/g)?.join('') ?? '').not.toContain('—');
    // Extraction only sees literal ids, so no wrapper may build one.
    expect(all).not.toMatch(/translate\(\{id: [^']/);
    // A limit hands a thread to another agent, never to another machine, and a finished thread is Resolved.
    expect(all).toMatch(/a new thread skips it and starts on the Windows PC/);
    expect(all).toMatch(/message: 'Resolved'/);
    expect(all).not.toMatch(/name="figma"/);
    const threshold = read('components/code/FlowStage.tsx').match(/const THRESHOLD = (\d+);/)?.[1];
    expect(threshold).toBe('99');
    expect(page).toContain('<Benefits />');
  });

  it('shows figures about SpecWithCode, each traceable to its source', () => {
    expect(copy).not.toMatch(/Codex every week|millions use|constellationr/);
    // The agents figure equals the named rows of the Supported harnesses table (Grok Build once, "Other ACP agents" not counted).
    const table = read('../docs/studio/harnesses.md').split('## Supported harnesses')[1].split('\n## ')[0];
    const rows = [...table.matchAll(/^\| ([^|]+?) \|/gm)].map(m => m[1]).filter(n => !/^(Harness|---|Other ACP agents)/.test(n));
    const harnesses = new Set(rows.map(n => n.replace(/ \(.*\)$/, '')));
    expect(copy).toContain(`<CountUp value={${harnesses.size}} />`);
    expect(copy).toMatch(/SPECWITHCODE_REPO_URL\}\/blob\/main\/LICENSE/);
    expect(copy).toMatch(/resells no tokens/);
    const ids = [...new Set([...copy.matchAll(/id="(code\.stats\.[\w.]+)"/g)].map(m => m[1]))];
    expect(ids).toHaveLength(9);
    for (const loc of ['de', 'es', 'fr', 'ja', 'ko', 'pt-BR', 'ru', 'zh-CN']) {
      const json: Record<string, {message: string}> = JSON.parse(read(`../i18n/${loc}/code.json`));
      for (const id of ids) expect(json[id]?.message?.trim(), `${loc} ${id}`).toBeTruthy();
      expect(Object.keys(json).filter(k => /^code\.stats\.(weeklyUsers|free)\./.test(k)), loc).toEqual([]);
    }
  });

  it('carries every benefit string in every locale', () => {
    const src = ['Benefits.tsx', 'visuals.tsx'].map(f => read(`components/code/benefits/${f}`)).join('\n');
    const ids = [...new Set([...src.matchAll(/id[:=] ?['"](code\.b\.[\w.]+)['"]/g)].map(m => m[1]))];
    expect(ids.length).toBeGreaterThan(90);
    const pairs = [...src.matchAll(/id: '(code\.b\.[\w.]+)', message: '((?:[^'\\]|\\.)*)'/g)];
    const seen = new Map<string, string>();
    for (const [, id, message] of pairs) { expect(seen.get(id) ?? message, id).toBe(message); seen.set(id, message); }
    for (const loc of ['de', 'es', 'fr', 'ja', 'ko', 'pt-BR', 'ru', 'zh-CN']) {
      const msgs = JSON.parse(read(`../i18n/${loc}/code.json`));
      expect(ids.filter(id => !msgs[id]?.message), loc).toEqual([]);
      expect(Object.keys(msgs).filter(k => /^code\.(subs\.(parallel|machines|handoff|usage)\.|subs\.intro$|subs\.plans\.ariaLabel$|more\.(harnesses|coordinator|machines)\.(title|body)$|more\.title$)/.test(k)), loc).toEqual([]);
      expect(ids.map(id => msgs[id].message).join('')).not.toContain('—');
    }
  });

  it('keeps the no-lock-in section inside what the released app writes (1586)', () => {
    const src = read('components/code/NoLockIn.tsx');
    const visible = src.slice(src.indexOf('const FORMATS'));
    expect(page).toContain('<NoLockIn />');
    expect(page.indexOf('<NoLockIn />')).toBeGreaterThan(page.indexOf('<Benefits />'));
    expect(page.indexOf('<NoLockIn />')).toBeLessThan(page.indexOf('id="start"'));
    expect(page).toMatch(/'no-lock-in'\]\) brokenLinks\.collectAnchor\(id\)/);
    expect(src).toContain('id="no-lock-in"');
    expect(visible).toMatch(/>No vendor lock-in\.</);
    // Only formats v1.1.4 reads or writes (reports/claims.md in increment 1586).
    const formats = visible.match(/const FORMATS = \[([^\]]+)\]/)?.[1].match(/'([^']+)'/g)?.map(f => f.slice(1, -1));
    expect(formats).toEqual(['.xlsx', '.csv', '.docx', '.pdf', '.md', '.excalidraw', '.pptx', '.svg', '.png', '.html']);
    // Sheets and designs export; only an opened .xlsx saves in place; the Excel caveat and cloud line stay.
    expect(visible).toMatch(/Sheets export to Excel \(\.xlsx\) and \.csv, and edits to an \.xlsx you open are saved back to the same file/);
    // PowerPoint is a slide-deck export only; the xlsx loss check does not catch every comment kind.
    expect(visible).toMatch(/slide decks also to PowerPoint/);
    expect(visible).not.toMatch(/Designs (and slides )?export to PowerPoint/);
    expect(visible).toMatch(/such as charts or pivot tables\./);
    expect(visible).not.toMatch(/pivot tables or comments/);
    expect(visible).toMatch(/hosted relay can also keep project titles, thread titles and thread activity status/);
    expect(visible).toMatch(/a selection of the recent conversation/);
    // Only the files a project makes live in its folder; chat transcripts do not.
    expect(visible).toMatch(/the files a project makes live in your project folder/);
    expect(visible).not.toMatch(/it lives in your project folder/);
    expect(visible).toMatch(/Cloud models still receive prompts and relevant context/);
    expect(visible).toMatch(/Chat transcripts are stored in a SQLite database on your own machine/);
    // No "all formats", no savings, no other product's feature by name, no fork wording, no em dash.
    expect(visible).not.toMatch(/\ball (well-known |open )?formats\b|every format|any format/i);
    expect(visible).not.toMatch(/T3|fork|Claude Projects|Projects in Claude|cheaper|save money|unlimited/i);
    expect(visible.match(/(message: '[^']*'|>[^<>{}]+<\/Translate>)/g)?.join('') ?? '').not.toContain('—');
    // Each named agent shows its own mark from the shared provider logos.
    for (const mark of ['claude', 'openai', 'copilot', 'gemini', 'cursor', 'opencode', 'deepseek']) {
      expect(visible).toContain(`{mark: '${mark}'`);
      expect(fs.existsSync(path.resolve(__dirname, '../../static/img/studio/providers', `${mark}.svg`))).toBe(true);
    }
    // The FAQ says what does not come out as files.
    expect(copy).toMatch(/Can I leave SpecWithCode and keep my work\?/);
    expect(copy).toMatch(/the app has no export for them yet/);
    expect(copy).toMatch(/slide decks also to PowerPoint/);
    expect(copy).not.toMatch(/designs export to PowerPoint/);
  });

  it('carries every no-lock-in string in every locale', () => {
    const src = read('components/code/NoLockIn.tsx') + page;
    const ids = [...new Set([...src.matchAll(/id[:=] ?['"](code\.(?:lockin|faq\.lockin)\.[\w.]+)['"]/g)].map(m => m[1]))];
    expect(ids.length).toBe(17);
    for (const loc of ['de', 'es', 'fr', 'ja', 'ko', 'pt-BR', 'ru', 'zh-CN']) {
      const msgs = JSON.parse(read(`../i18n/${loc}/code.json`));
      expect(ids.filter(id => !msgs[id]?.message), loc).toEqual([]);
      expect(ids.map(id => msgs[id].message).join(''), loc).not.toContain('—');
      expect(msgs['code.lockin.formats.body'].message, loc).toContain('.excalidraw');
    }
  });
});
