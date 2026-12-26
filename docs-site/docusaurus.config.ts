import type {PrismTheme} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import {englishOnlySitemapPatterns} from './src/data/englishOnlyPaths';
import {PERSI_URL, redirectedCodeSitemapPatterns} from './src/lib/persiUrl';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const weaveShellScript = readFileSync(join(__dirname, 'src/css/weave-shell.js'), 'utf8');

// Prism theme built from Weave tokens (src/css/weave.css). CSS variables resolve per
// data-theme, so the same object serves light and dark: calm, low-chroma, iris used sparingly.
const weavePrismTheme: PrismTheme = {
  plain: {color: 'var(--wv-ink)', backgroundColor: 'var(--wv-sunken)'},
  styles: [
    {types: ['comment', 'prolog', 'doctype', 'cdata'], style: {color: 'var(--wv-muted)', fontStyle: 'italic'}},
    {types: ['punctuation', 'operator'], style: {color: 'var(--wv-muted)'}},
    {types: ['keyword', 'selector', 'important', 'atrule', 'builtin'], style: {color: 'var(--wv-iris)'}},
    {types: ['string', 'char', 'attr-value', 'regex', 'inserted'], style: {color: 'var(--wv-pass)'}},
    {types: ['number', 'boolean', 'constant', 'symbol', 'entity', 'url'], style: {color: 'var(--wv-warn)'}},
    {types: ['function', 'class-name', 'tag', 'property', 'attr-name', 'variable'], style: {color: 'var(--wv-ink)', fontWeight: '500'}},
    {types: ['deleted'], style: {color: 'var(--wv-fail)'}},
    {types: ['italic'], style: {fontStyle: 'italic'}},
    {types: ['bold'], style: {fontWeight: '600'}},
  ],
};

// Same set the Persi app ships. English is the default and the fallback.
const TUTORIAL_CATALOGUE: {renamed?: Record<string, string>; retired?: Record<string, string | null>} = JSON.parse(readFileSync(join(__dirname, 'src/data/tutorials.json'), 'utf8'));
const TRANSLATED_LOCALES = ['de', 'es', 'fr', 'ja', 'ko', 'pt-BR', 'ru', 'zh-CN'];

const config: Config = {
  title: 'SpecWeave',
  tagline: 'Change agents. Keep the thread.',
  // An .ico favicon for broad compatibility (Teams, etc.)
  favicon: 'favicon.ico?v=8e026b3c',

  future: {
    v4: true, // Improve compatibility with the upcoming Docusaurus v4
  },

  // Production URL
  url: 'https://spec-weave.com',
  baseUrl: '/',
  // GitHub Pages serves docs/x/index.html and 301s /docs/x to /docs/x/.
  // Emit the slash form so canonicals and sitemap URLs are not redirects.
  trailingSlash: true,

  // Anonymous download click counts (src/lib/siteEvents.ts).
  clientModules: ['./src/clientModules/siteEvents.ts'],

  // SEO: Schema.org structured data for search engines
  headTags: [
    // Weave shell: applies a light or dark choice carried from verified-skill.com before the
    // theme script reads it. The content is design/weave/weave-shell.js, unchanged.
    {tagName: 'script', attributes: {'data-weave-shell': 'true'}, innerHTML: weaveShellScript},
    // Cloudflare injects its same-origin analytics beacon at the production edge.
    // A second manual snippet sends duplicate reports to the cross-origin endpoint.
    {
      tagName: 'script',
      attributes: {
        type: 'application/ld+json',
      },
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Organization',
        '@id': 'https://spec-weave.com/#org',
        name: 'SpecWeave',
        url: 'https://spec-weave.com',
        logo: 'https://spec-weave.com/img/logo.svg?v=8e026b3c',
        sameAs: [
          'https://github.com/anton-abyzov/specweave',
          'https://www.npmjs.com/package/specweave',
          'https://github.com/anton-abyzov/persi',
          'https://www.youtube.com/@antonabyzov',
          'https://x.com/aabyzov',
          'https://discord.gg/UYg4BGJ65V',
        ],
      }),
    },
    {
      tagName: 'script',
      attributes: {
        type: 'application/ld+json',
      },
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        '@id': 'https://spec-weave.com/#cli',
        name: 'SpecWeave',
        description:
          'Open-source CLI that keeps AI coding work in git as a short spec, an append-only task ledger and a handoff, so Claude Code, Codex, Grok Build, Gemini CLI or another account can pick up where the last session stopped.',
        url: 'https://spec-weave.com',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Linux, macOS, Windows',
        downloadUrl: 'https://www.npmjs.com/package/specweave',
        installUrl: 'https://spec-weave.com/docs/getting-started/installation/',
        license: 'https://opensource.org/licenses/MIT',
        codeRepository: 'https://github.com/anton-abyzov/specweave',
        author: {'@type': 'Person', name: 'Anton Abyzov', url: 'https://github.com/anton-abyzov'},
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      }),
    },
    {
      tagName: 'script',
      attributes: {
        type: 'application/ld+json',
      },
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        '@id': 'https://spec-weave.com/#website',
        publisher: {'@id': 'https://spec-weave.com/#org'},
        name: 'SpecWeave',
        url: 'https://spec-weave.com',
      }),
    },
    // Additional favicon links for broad compatibility (Apple, Android, etc.)
    {
      tagName: 'link',
      attributes: {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: '/apple-touch-icon.png?v=8e026b3c',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'manifest',
        href: '/site.webmanifest?v=8e026b3c',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'icon',
        type: 'image/png',
        sizes: '32x32',
        href: '/favicon-32x32.png?v=8e026b3c',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'icon',
        type: 'image/png',
        sizes: '16x16',
        href: '/favicon-16x16.png?v=8e026b3c',
      },
    },
  ],

  // GitHub pages config (for edit links)
  organizationName: 'anton-abyzov',
  projectName: 'specweave',

  onBrokenLinks: 'throw',

  // Landing pages and navigation are translated. Docs, blog and the other
  // sections in src/data/englishOnlyPaths.ts are not: every locale builds them
  // from the English source, and their canonical URL points at the English page
  // (src/theme/Layout) so search engines index one copy.
  i18n: {
    defaultLocale: 'en',
    locales: process.env.DOCS_ENGLISH_ONLY === '1' ? ['en'] : ['en', ...TRANSLATED_LOCALES],
    localeConfigs: {
      en: {label: 'English', htmlLang: 'en'},
      de: {label: 'Deutsch', htmlLang: 'de'},
      es: {label: 'Español', htmlLang: 'es'},
      fr: {label: 'Français', htmlLang: 'fr'},
      ja: {label: '日本語', htmlLang: 'ja'},
      ko: {label: '한국어', htmlLang: 'ko'},
      'pt-BR': {label: 'Português (Brasil)', htmlLang: 'pt-BR'},
      ru: {label: 'Русский', htmlLang: 'ru'},
      'zh-CN': {label: '简体中文', htmlLang: 'zh-CN'},
    },
  },

  // Mermaid diagrams support
  markdown: {
    mermaid: true,
    format: 'mdx',
    hooks: {
      onBrokenMarkdownLinks: 'warn',
      onBrokenMarkdownImages: () => {},
    },
  },
  themes: [
    '@docusaurus/theme-mermaid',
    [
      require.resolve('@easyops-cn/docusaurus-search-local'),
      {
        hashed: true,
        indexPages: true,
        docsRouteBasePath: '/docs',
        blogRouteBasePath: '/blog',
        searchBarShortcut: true,
        searchBarShortcutHint: true,
        searchBarPosition: 'right',
        highlightSearchTermsOnTargetPage: true,
        docsDir: 'docs',
        blogDir: 'blog',
        // The Persi changelog stays out of search until its public launch (changelog/README.md).
        ignoreFiles: [/(^|\/)code\/changelog(\/|$)/],
      },
    ],
  ],

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          // PR-only pages must link to the source revision that contains them.
          editUrl: `https://github.com/anton-abyzov/specweave/tree/${process.env.DOCS_SOURCE_REF || 'develop'}/docs-site/`,
          // Use docs/ folder as source (standard Docusaurus location)
          path: './docs',
          routeBasePath: 'docs',
          showLastUpdateTime: true,
          showLastUpdateAuthor: true,
          // The deployment workflow copies the GitHub README here. Keep one
          // introduction in search, with the old overview URL redirected below.
          exclude: ['**/_*.{js,jsx,ts,tsx,md,mdx}', '**/_*/**', '**/__tests__/**', 'overview/readme.md'],
        },
        blog: {
          showReadingTime: true,
          feedOptions: {
            type: ['rss', 'atom'],
            xslt: true,
          },
          editUrl: `https://github.com/anton-abyzov/specweave/tree/${process.env.DOCS_SOURCE_REF || 'develop'}/docs-site/`,
          blogTitle: 'SpecWeave Blog',
          blogDescription: 'SpecWeave and Persi releases, tutorials and notes on running Claude Code, Codex and other coding agents together.',
          postsPerPage: 10,
          blogSidebarTitle: 'Recent posts',
          blogSidebarCount: 5,
        },
        sitemap: {
          lastmod: 'date',
          // Search results are navigational, not a page we want indexed.
          // Keep this explicit as well as the rendered noindex directive.
          // Tag, archive and author lists are thin pages, so they stay out too.
          ignorePatterns: [
            '/search', '/search/**', '/docs/tags/**', '/blog/tags/**', '/blog/archive/**', '/blog/authors/**',
            // The page that sends a phone to its app store is noindex, in every language.
            '/code/get/', '/*/code/get/',
            // Persi pages that Cloudflare 301-redirects to persi.dev (src/lib/persiUrl.ts): the English
            // ones and, since 24 December 2026, their /<locale>/code/ copies.
            ...redirectedCodeSitemapPatterns(TRANSLATED_LOCALES),
            // The Persi changelog is unlisted (noindex) until its public launch: changelog/README.md.
            '/code/changelog/', '/code/changelog/**',
            // Untranslated sections (docs, blog, legal, tutorial guides) canonicalize to English.
            ...TRANSLATED_LOCALES.flatMap(englishOnlySitemapPatterns),
          ],
        },
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  plugins: [
    function preserveDocumentationExamples() {
      return {
        name: 'preserve-documentation-examples',
        injectHtmlTags() {
          // Keep email-like command examples intact at Cloudflare's edge.
          // https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/
          return {
            preBodyTags: ['<!--email_off-->'],
            postBodyTags: ['<!--/email_off-->'],
          };
        },
      };
    },
    // One guide page per published tutorial at /tutorials/<slug>/, from src/data/tutorials.json.
    require.resolve('./plugins/tutorial-pages'),
    // The Persi changelog at /code/changelog/ and its RSS feed, from changelog/entries/*.md.
    require.resolve('./plugins/changelog-pages'),
    [
      '@docusaurus/plugin-client-redirects',
      {
        // Pages removed or merged over time, pointed at the page that replaced them.
        redirects: [
          // spec-weave.com/code/ and /code/download/ redirect to persi.dev at Cloudflare, so go there directly.
          {from: ['/studio'], to: PERSI_URL + '/'},
          // The Conductor comparison moved to persi.dev, 23 December 2026.
          {from: ['/code/compare/conductor'], to: PERSI_URL + '/compare/conductor/'},
          // specwithcode.com/<path> forwards to /code/<path>; pricing lives at the site root.
          {from: ['/code/pricing'], to: '/pricing'},
          // Guides renamed from the app's earlier name to Persi (tutorials.json `renamed`), 11 December 2026.
          ...Object.entries(TUTORIAL_CATALOGUE.renamed ?? {}).map(([from, to]) => ({from: [`/tutorials/${from}`], to: `/tutorials/${to}`})),
          // Guides retired for the guide that covers them now, or the tutorials overview (tutorials.json `retired`), 26 December 2026.
          ...Object.entries(TUTORIAL_CATALOGUE.retired ?? {}).map(([from, to]) => ({from: [`/tutorials/${from}`], to: to ? `/tutorials/${to}` : '/tutorials'})),
          // Per-agent first-task videos taken down for re-recording, 28 October 2026.
          {from: ['/tutorials/specwithcode-claude-code', '/tutorials/specwithcode-codex', '/tutorials/specwithcode-opencode', '/tutorials/specwithcode-grok', '/tutorials/specwithcode-antigravity'], to: '/tutorials'},
          {from: ['/download', '/code/downloads', '/specwithcode/download', '/studio/download'], to: PERSI_URL + '/download/'},
          {from: ['/docs/guides/specweave-vs-speckit'], to: '/docs/compare/specweave-vs-github-spec-kit'},
          {from: ['/docs', '/docs/overview'], to: '/docs/overview/introduction'},
          {from: ['/docs/intro', '/docs/quick-start', '/docs/features', '/docs/overview/features', '/docs/guides/life-automation', '/docs/guides/meta-capability'], to: '/docs/overview/introduction'},
          {from: ['/docs/guides/programmable-skills', '/docs/guides/extensible-skills', '/docs/skills/extensible-skills', '/docs/guides/claude-skills-deep-dive', '/docs/guides/self-improving-skills', '/docs/skills/extensible/self-improving-skills', '/docs/skills/extensible/skill-generation', '/docs/skills/extensible/extensible-skills-guide', '/docs/guides/agent-skills-extensibility-analysis'], to: '/docs/skills/extensible/extensible-skills'},
          {from: ['/docs/guides/skill-development-guidelines', '/docs/skills/skill-development-guidelines'], to: '/docs/skills/extensible/skill-development-guidelines'},
          {from: ['/docs/guides/skills-ecosystem-security', '/docs/skills/skills-ecosystem-security'], to: '/docs/skills/verified/skills-ecosystem-security'},
          {from: ['/docs/guides/secure-skill-factory-standard', '/docs/skills/secure-skill-factory-standard'], to: '/docs/skills/verified/secure-skill-factory-standard'},
          {from: ['/docs/skills/verified-skills'], to: '/docs/skills/verified/verified-skills'},
          {from: ['/docs/overview/skills-as-programs', '/docs/overview/skills-as-structured-expertise', '/docs/overview/plugins-ecosystem', '/docs/overview/skills-and-capabilities'], to: '/docs/skills'},
          {from: ['/docs/guides/skill-discovery-evaluation'], to: '/docs/skills/skill-discovery-evaluation'},
          {from: ['/docs/guides/skill-contradiction-resolution'], to: '/docs/skills/skill-contradiction-resolution'},
          {from: ['/docs/enterprise/compliance-standards', '/docs/reference/compliance-standards', '/docs/guides/compliance-standards'], to: '/docs/enterprise'},
          {from: ['/docs/guides/cost-tracking', '/docs/guides/cost-optimization'], to: '/docs/reference/cost-tracking'},
          {from: ['/docs/guides/core-concepts/living-docs-sync-strategy', '/docs/guides/core-concepts/who-benefits-from-living-docs', '/docs/guides/core-concepts/living-documentation', '/docs/guides/intelligent-living-docs-sync', '/docs/guides/multilingual-guide', '/docs/guides/migration-v024', '/docs/guides/migration-v031-project-fields', '/docs/guides/specweave-2', '/docs/guides/core-concepts/background-jobs', '/docs/glossary/terms/living-docs'], to: '/docs/guides/specweave-3'},
          {from: ['/docs/commands/command-decision-tree', '/docs/commands/overview', '/docs/reference/command-decision-tree', '/docs/guides/command-reference-by-priority', '/docs/reference/use-case-guide'], to: '/docs/reference/commands'},
          {from: ['/docs/guides/github-integration', '/docs/guides/external-tool-sync', '/docs/enterprise/github-migration', '/docs/integrations/issue-trackers', '/docs/guides/integrations/issue-trackers', '/docs/guides/integrations/external-tools-overview', '/docs/guides/bidirectional-linking', '/docs/guides/github-action-setup', '/docs/academy/specweave-essentials/07-external-tools', '/docs/academy/specweave-essentials/external-tools'], to: '/docs/guides/github-sync'},
          {from: ['/docs/guides/sync-strategies', '/docs/guides/sync-configuration', '/docs/guides/spec-bidirectional-sync', '/docs/guides/spec-commit-sync', '/docs/guides/status-sync-guide', '/docs/guides/status-sync-migration'], to: '/docs/reference/sync-cli'},
          {from: ['/docs/guides/multi-project-sync-architecture', '/docs/guides/umbrella-sync-routing', '/docs/guides/hierarchy-mapping', '/docs/guides/ado-multi-project-migration', '/docs/enterprise/jira-migration', '/docs/enterprise/azure-devops-migration'], to: '/docs/guides/jira-ado-sync'},
          {from: ['/docs/guides/multi-project-setup', '/docs/guides/repository-selection'], to: '/docs/reference/configuration'},
          {from: ['/docs/guides/agent-teams-setup'], to: '/docs/guides/agent-teams-and-swarms'},
          {from: ['/docs/guides/getting-started/quickstart', '/docs/overview/no-docs-needed', '/docs/guides/specweave-learning-journey', '/docs/guides/mobile/react-native-setup-guide', '/docs/academy', '/docs/academy/specweave-essentials', '/docs/academy/fundamentals', '/docs/academy/talks', '/docs/academy/talks/skills-plugins-marketplaces', '/docs/academy/videos', '/docs/academy/videos/opencode-web-calculator', '/docs/academy/videos/005-opencode-web-calculator', '/docs/academy/fundamentals/ai-development-fundamentals', '/docs/academy/fundamentals/backend-fundamentals', '/docs/academy/fundamentals/enterprise-app-development', '/docs/academy/fundamentals/frontend-fundamentals', '/docs/academy/fundamentals/iac-fundamentals', '/docs/academy/fundamentals/ml-fundamentals', '/docs/academy/fundamentals/security-fundamentals', '/docs/academy/fundamentals/software-engineering-roles', '/docs/academy/fundamentals/testing-fundamentals', '/docs/learn/backend/backend-fundamentals', '/docs/learn/foundations/claude-code-basics', '/docs/learn/foundations/enterprise-app-development', '/docs/learn/foundations/software-engineering-roles', '/docs/learn/foundations/terminal-empowerment', '/docs/learn/frontend/frontend-fundamentals', '/docs/learn/infrastructure/iac-fundamentals', '/docs/learn/ml-ai/ml-fundamentals', '/docs/learn/testing/testing-fundamentals', '/docs/learn/testing/cli-integration-testing', '/docs/academy/specweave-essentials/01-getting-started', '/docs/academy/specweave-essentials/getting-started'], to: '/docs/getting-started'},
          {from: ['/docs/guides/getting-started/nvm-global-packages-fix', '/docs/guides/strategic-init', '/docs/glossary/terms/strategic-init', '/docs/academy/specweave-essentials/12-init-deep-dive', '/docs/academy/specweave-essentials/init-deep-dive'], to: '/docs/getting-started/installation'},
          {from: ['/docs/academy/specweave-essentials/02-three-file-structure', '/docs/academy/specweave-essentials/three-file-structure', '/docs/guides/project-specific-tasks', '/docs/guides/specs-organization-guide', '/docs/glossary/terms/project-specific-tasks'], to: '/docs/guides/core-concepts/what-is-an-increment'},
          {from: ['/docs/academy/specweave-essentials/03-your-first-increment', '/docs/academy/specweave-essentials/your-first-increment'], to: '/docs/getting-started/first-increment'},
          {from: ['/docs/academy/specweave-essentials/04-the-next-command', '/docs/academy/specweave-essentials/the-next-command', '/docs/academy/specweave-essentials/05-quality-gates', '/docs/academy/specweave-essentials/quality-gates', '/docs/academy/specweave-essentials/06-tdd-workflow', '/docs/academy/specweave-essentials/tdd-workflow', '/docs/academy/specweave-essentials/10-advanced-patterns', '/docs/academy/specweave-essentials/advanced-patterns', '/docs/guides/brainstorming', '/docs/guides/deep-interview-mode', '/docs/guides/best-practices', '/docs/guides/deployment-platforms', '/docs/workflows/deployment', '/docs/workflows/design', '/docs/workflows/greenfield', '/docs/workflows/hotfix', '/docs/workflows/implementation', '/docs/workflows/planning', '/docs/workflows/research', '/docs/workflows/validation'], to: '/docs/workflows/overview'},
          {from: ['/docs/academy/specweave-essentials/08-ai-model-selection', '/docs/academy/specweave-essentials/ai-model-selection'], to: '/docs/guides/model-selection'},
          {from: ['/docs/academy/specweave-essentials/09-troubleshooting', '/docs/academy/specweave-essentials/troubleshooting', '/docs/guides/troubleshooting/common-errors', '/docs/guides/troubleshooting/emergency-recovery'], to: '/docs/guides/troubleshooting'},
          {from: ['/docs/academy/specweave-essentials/11-vibe-coding-problem', '/docs/academy/specweave-essentials/vibe-coding-problem', '/docs/overview/philosophy', '/docs/overview/ai-revolution-context', '/docs/guides/ai-coding-benchmarks'], to: '/docs/overview/why-specweave'},
          {from: ['/docs/academy/specweave-essentials/13-increment-lifecycle', '/docs/academy/specweave-essentials/increment-lifecycle', '/docs/guides/backlog-management', '/docs/guides/scheduling-and-planning'], to: '/docs/guides/increment-status-reference'},
          {from: ['/docs/overview/claude-code-basics', '/docs/overview/claude-code-architecture'], to: '/docs/guides/claude-code-projects'},
          {from: ['/docs/guides/core-concepts/skills-first-architecture', '/docs/guides/lazy-plugin-loading', '/docs/guides/plugin-management', '/docs/glossary/terms/skills-vs-agents'], to: '/docs/reference/skills'},
          {from: ['/docs/guides/core-concepts/deterministic-llm-hybrid'], to: '/docs/guides/jev-system-one'},
          {from: ['/docs/guides/openclaw-agent-setup'], to: '/docs/integrations/generic-ai-tools'},
          {from: ['/docs/guides/analytics-dashboard', '/docs/guides/dashboard/activity', '/docs/guides/dashboard/agents', '/docs/guides/dashboard/config', '/docs/guides/dashboard/errors', '/docs/guides/dashboard/hooks', '/docs/guides/dashboard/marketplace', '/docs/guides/dashboard/notifications', '/docs/guides/dashboard/plugins', '/docs/guides/dashboard/services'], to: '/docs/guides/dashboard'},
          {from: ['/docs/glossary', '/docs/glossary/index-by-category', '/docs/glossary/terms/intelligent-model-selection', '/docs/glossary/terms/project-detection'], to: '/docs/glossary/overview'},
          {from: ['/docs/api'], to: '/docs/reference'},
          {from: ['/docs/compare/specwithcode-vs-opencode-t3-code'], to: '/docs/compare/specwithcode-vs-opencode'},
          // 404s reported by Search Console (2026-10-26).
          {from: ['/docs/commands/auto', '/docs/commands/auto-status', '/docs/commands/cancel-auto'], to: '/docs/guides/autonomous-execution'},
          {from: ['/docs/commands/pause', '/docs/commands/resume', '/docs/commands/abandon', '/docs/commands/status-management'], to: '/docs/guides/increment-status-reference'},
          {from: ['/docs/commands/help', '/docs/commands/doctor', '/docs/commands/analytics', '/docs/commands/docs', '/docs/commands/jobs', '/docs/commands/save'], to: '/docs/reference/commands'},
          {from: ['/docs/commands/do', '/docs/glossary/terms/role-orchestrator', '/docs/glossary/terms/pm-agent', '/docs/glossary/terms/architect-agent', '/docs/troubleshooting/plugin-naming-conventions.md'], to: '/docs/reference/skills'},
          {from: ['/docs/commands/grill'], to: '/docs/guides/grill-and-glossary'},
          {from: ['/docs/enterprise/monolith-to-microservices', '/docs/enterprise/knowledge-transfer-migration', '/docs/enterprise/case-study-migration', '/docs/skills/brownfield-analyzer'], to: '/docs/workflows/brownfield'},
          {from: ['/docs/enterprise/multi-environment-deployment', '/docs/enterprise/release-management'], to: '/docs/enterprise'},
          {from: ['/docs/academy/specweave-essentials/14-github-integration', '/docs/academy/specweave-essentials/github-integration', '/docs/guides/external-tool-integration.md'], to: '/docs/guides/github-sync'},
          {from: ['/docs/academy/specweave-essentials/15-jira-integration', '/docs/academy/specweave-essentials/jira-integration', '/docs/glossary/terms/jira'], to: '/docs/guides/jira-ado-sync'},
          {from: ['/docs/api/status-sync-api.md'], to: '/docs/reference/sync-cli'},
          {from: ['/docs/guides/living-docs-sync.md', '/docs/guides/intelligent-living-docs-sync.md', '/guides/intelligent-living-docs-sync.md', '/docs/glossary/terms/specweave-sync-docs'], to: '/docs/guides/specweave-3'},
          {from: ['/docs/guides/dashboard/sync'], to: '/docs/guides/dashboard'},
          {from: ['/docs/glossary/README', '/docs/glossary/categories/frontend-category', '/docs/glossary/categories/infrastructure-category', '/docs/glossary/categories/backend-category', '/docs/glossary/categories/performance-category'], to: '/docs/glossary/overview'},
          {from: ['/docs/glossary/terms/specweave-increment'], to: '/docs/glossary/terms/increments'},
          {from: ['/docs/glossary/terms/copied-acs-and-tasks', '/docs/guides/spec-task-mapping.md'], to: '/docs/glossary/terms/ac-id'},
          {from: ['/docs/glossary/terms/plan-md'], to: '/docs/guides/core-concepts/what-is-an-increment'},
          {from: ['/docs/skills/verified/skill-discovery-evaluation', '/docs/skills/verified/skill-discovery-evaluation.md'], to: '/docs/skills/skill-discovery-evaluation'},
          {from: ['/docs/skills/verified/skill-contradiction-resolution', '/docs/skills/verified/skill-contradiction-resolution.md'], to: '/docs/skills/skill-contradiction-resolution'},
          {from: ['/docs/skills/guides/agent-skills-extensibility-analysis.md'], to: '/docs/skills/extensible/extensible-skills'},
          {from: ['/docs/academy/videos/003-clawhub-postmortem.md', '/docs/academy/videos/clawhub-postmortem'], to: '/docs/skills/verified/skills-ecosystem-security'},
          {from: ['/blog/docs/skills/secure-skill-factory-standard'], to: '/docs/skills/verified/secure-skill-factory-standard'},
          {from: ['/docs/troubleshooting/skill-truncation-budget.md'], to: '/docs/guides/troubleshooting'},
          {from: ['/docs/overview/CHANGELOG.md'], to: '/docs/reference/changelog'},
          {from: ['/docs/guides/lsp-code-intelligence'], to: '/docs/guides/lsp-integration'},
          {from: ['/docs/getting-started/quickstart', '/docs/guides/getting-started'], to: '/docs/getting-started'},
          {from: ['/guides/agent-teams-and-swarms'], to: '/docs/guides/agent-teams-and-swarms'},
          {from: ['/overview/introduction'], to: '/docs/overview/introduction'},
          {from: ['/glossary/terms/claude-code'], to: '/docs/integrations'},
        ],
      },
    ],
  ],

  themeConfig: {
    image: 'img/og-weave.jpg',

    // themeConfig.image already emits og:image and twitter:image for every page
    metadata: [
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:site', content: '@aabyzov' },
      { name: 'twitter:creator', content: '@aabyzov' },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: 'SpecWeave' },
      {
        name: 'keywords',
        content:
          'switch from Claude Code to Codex, Claude Code usage limit, AI coding agent handoff, spec-driven development, AGENTS.md, Claude Code Projects, Codex, Grok Build, Gemini CLI',
      },
    ],

    // Color mode configuration
    colorMode: {
      defaultMode: 'light',
      disableSwitch: false,
      respectPrefersColorScheme: true,
    },

    // Navbar: SpecWeave is a wordmark (no image); the indigo tile belongs to Persi.
    // The Weave family bar above it lives in src/theme/Navbar/index.tsx.
    navbar: {
      title: 'SpecWeave',
      // One item set per product: custom.css shows the set that matches .sw-shell[data-product].
      // The product switch itself is the family bar above the navbar.
      items: [
        {to: '/product', label: 'CLI', position: 'left', className: 'nav-specweave'},
        {to: '/integrations', label: 'Integrations', position: 'left', className: 'nav-specweave'},
        {to: '/code/#start', label: 'How it works', position: 'left', className: 'nav-specwithcode', activeBaseRegex: '^$'},
        {to: '/code/#skills', label: 'Skills', position: 'left', className: 'nav-specwithcode', activeBaseRegex: '^$'},
        {type: 'docSidebar', sidebarId: 'docsSidebar', position: 'left', label: 'Docs'},
        {to: '/tutorials', label: 'Tutorials', position: 'left'},
        {
          href: 'https://github.com/anton-abyzov/specweave',
          position: 'right',
          className: 'header-github-link',
          'aria-label': 'SpecWeave on GitHub',
        },
        {to: '/docs/getting-started', label: 'Get the CLI', position: 'right', className: 'wv-btn wv-btn--primary wv-btn--sm nav-cta nav-specweave'},
        {to: '/code/download/', label: 'Download', position: 'right', className: 'wv-btn wv-btn--primary wv-btn--sm nav-cta nav-specwithcode'},
        {type: 'localeDropdown', position: 'right'},
        {type: 'search', position: 'right'},
      ],
    },

    // Footer configuration
    footer: {
      style: 'dark',
      // Columns live in src/theme/Footer/index.tsx (swizzled).
      copyright: `Copyright © ${new Date().getFullYear()} SpecWeave.`,
    },

    // Mermaid: calm built-in bases per theme; custom.css tints nodes and lines with Weave tokens,
    // which flip with data-theme. No hex values here, because options apply to both themes.
    mermaid: {
      theme: {light: 'neutral', dark: 'dark'},
      options: {
        fontFamily: '"Schibsted Grotesk", ui-sans-serif, -apple-system, "Segoe UI", sans-serif',
        themeVariables: {
          fontFamily: '"Schibsted Grotesk", ui-sans-serif, -apple-system, "Segoe UI", sans-serif',
          fontSize: '15px',
        },
      },
    },

    // Prism syntax highlighting
    prism: {
      // One theme for both modes: every color is a Weave token, so it follows data-theme.
      theme: weavePrismTheme,
      darkTheme: weavePrismTheme,
      additionalLanguages: [
        'bash',
        'typescript',
        'javascript',
        'yaml',
        'json',
        'markdown',
        'python',
        'go',
        'rust',
        'java',
        'csharp',
      ],
    },

    // Announcement bar (for important updates)

  } satisfies Preset.ThemeConfig,
};

export default config;
