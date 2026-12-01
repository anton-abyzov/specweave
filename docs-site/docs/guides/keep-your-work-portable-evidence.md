---
title: "Evidence: keep your work portable"
description: "The source for every claim in the portability guide: exact quotes from Anthropic, Google and OpenAI, and file and line links into SpecWeave and SpecWithCode."
slug: /guides/keep-your-work-portable-evidence
---

# Evidence: keep your work portable

Sources for [Keep Claude Code. Keep your work portable.](/docs/guides/keep-your-work-portable)

File and line references link to the exact commits that were read: SpecWithCode [`d286d0616`](https://github.com/anton-abyzov/specwithcode/tree/d286d06167a470bdec86db2f9f6b728076a45931) and SpecWeave [`be74fad0a`](https://github.com/anton-abyzov/specweave/tree/be74fad0a236690b2f98bfa285ca5a5af0912f6f).

Anthropic pages were fetched on November 30, 2026. Quotes are exact.

## Section 1: Claude Code and Claude apps

| Claim | Source |
|---|---|
| Supported with Claude models only | "Anthropic doesn't endorse, maintain, or audit third-party gateway products, and doesn't support routing Claude Code to non-Claude models through any gateway." https://code.claude.com/docs/en/llm-gateway.md |
| It can still be pointed at another endpoint | SpecWithCode's open-model route "runs Claude Code against a model that is not Anthropic's", with six presets: [`docs/studio/open-models.md:3,13-18`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/studio/open-models.md#L3-L18) in the app repository |
| Session file, internal format, 30 days | "By default, Claude Code stores transcripts as JSONL at `~/.claude/projects/<project>/<session-id>.jsonl`"; "The entry format is internal to Claude Code and changes between versions, so scripts that parse these files directly can break on any release."; a settings table row: change the 30-day retention with `cleanupPeriodDays`. https://code.claude.com/docs/en/sessions.md |
| Claude Code resumes its own transcript by path | Table row for `claude --resume <transcript-path>`: "Resumes the session stored in the `.jsonl` transcript file at that absolute path". https://code.claude.com/docs/en/sessions.md |
| `/export` is plain text | "Run `/export` to open a menu that lets you copy the current conversation to your clipboard or save it as a plain-text file." Same page. |
| Usage follows the active credential | "When multiple credentials are present, Claude Code chooses one in this order:" (cloud provider credentials first, ending with "Subscription OAuth credentials from `/login`"); with an expired login and another saved credential, "requests can use that credential instead, billed to its organization." https://code.claude.com/docs/en/authentication.md |
| A cloud provider bills its own way | Comparison table: Billing "PAYG through AWS" (Bedrock) and "PAYG through GCP" (Vertex AI); Authentication "API key or AWS credentials" and "GCP credentials". https://code.claude.com/docs/en/third-party-integrations.md |
| Reads `AGENTS.md` | "Claude Code can read `AGENTS.md` as your project instructions"; by default only when no `CLAUDE.md` exists. https://code.claude.com/docs/en/memory.md |
| Skills are an open standard | "Claude Code skills follow the Agent Skills open standard, which works across multiple AI tools." https://code.claude.com/docs/en/skills.md |
| MCP is an open standard | "the Model Context Protocol (MCP), an open source standard for AI-tool integrations" https://code.claude.com/docs/en/mcp.md |
| Claude app: online and signed in | "You need to be online and signed in to Claude to open an app." https://claude.com/resources/articles/install-as-app |
| Claude app: usage | "Building an app, and any requests an app makes to Claude, count toward your plan's usage limits." https://support.claude.com/en/articles/18516354-install-an-artifact-as-an-app |
| Claude app: tie to the artifact | "Claude usually offers to uninstall the app when you open it." Same page. |
| Claude app: desktop features, each asked first | "An app has to ask before it uses any of these features." The page lists notifications, keyboard shortcuts, floating over other windows, a menu bar or tray item, and "Full access to this computer". https://support.claude.com/en/articles/18516354-install-an-artifact-as-an-app |
| Artifact content can be copied, downloaded or exported | "Use the controls at the top of the artifact panel to view the code, copy the content, or download it." (artifacts made in a chat before September 16, 2026); template artifacts: "Click "Export."" https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them |
| Claude app: sizes | "Each file can be up to 20 MB (2 MB for SVG images), and an artifact can hold up to 5000 files and 1 GB in total."; "an artifact can store up to 100 MB of data and 25,000 documents". https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them |
| Open-model presets include local runtimes | Ollama and LM Studio among the presets: [`docs/studio/open-models.md:13-18`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/studio/open-models.md#L13-L18) in the app repository |

Not found on Anthropic's pages: whether merely opening an app counts toward usage, and whether a new (non-legacy) artifact's code can be downloaded.

## Section 2: SpecWeave

| Claim | Source  |
|---|---|
| One folder, `spec.md` and `ledger.jsonl` | [`README.md:68`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/README.md#L68) |
| Folder also holds `metadata.json` and `reports/` | [`docs-site/docs/faq.md:43-46`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/docs-site/docs/faq.md#L43-L46) |
| Ledger is one JSON object per line, append-only | [`src/core/tasks/ledger.ts:4-11`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/src/core/tasks/ledger.ts#L4-L11) |
| No service, database or private session | "Nothing lives in a service, a database or one tool's private session, which is why any tool can continue the work." [`docs-site/docs/overview/how-it-works.md:8`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/docs-site/docs/overview/how-it-works.md#L8); no database package in [`package.json:105-122`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/package.json#L105-L122) |
| Any tool that reads files and runs a shell | [`docs-site/docs/faq.md:15`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/docs-site/docs/faq.md#L15) |
| Codex reads `AGENTS.md` directly | "Codex reads `AGENTS.md` files before doing any work." https://learn.chatgpt.com/docs/agent-configuration/agents-md |
| Gemini CLI reads `AGENTS.md` only when configured | "While `GEMINI.md` is the default filename, you can configure this in your `settings.json` file."; "To specify a different name or a list of names, use the `context.fileName` property." https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/gemini-md.md |
| `init` writes `AGENTS.md` and a `CLAUDE.md` that imports it | [`README.md:27`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/README.md#L27) |
| Handoff goes through your git remote only | [`src/core/session/handoff-remote.ts:6-17`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/src/core/session/handoff-remote.ts#L6-L17), [`docs-site/docs/faq.md:31-35`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/docs-site/docs/faq.md#L31-L35) |
| MIT, no login command, no telemetry found | [`LICENSE:1`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/LICENSE#L1), [`package.json:78`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/package.json#L78); no auth command in `bin/specweave.js`; no telemetry package in `src/` or `bin/` |

The ledger line in the explainer shows the real field names (`t`, `e`, `by`, `at`) with made-up values. 

## Section 2: SpecWithCode

| Claim | Source  |
|---|---|
| Free, MIT, no account, no resale | "Free, no account, bring your own subscriptions or API keys. SpecWithCode sells no inference and adds no markup." [`README.md:69`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/README.md#L69); [`LICENSE:1-3`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/LICENSE#L1-L3) |
| Agents it runs | Drivers Codex, Claude, Cursor, Grok, Muse, OpenCode, Antigravity, Pi and the ACP registry: [`apps/server/src/provider/builtInDrivers.ts:55-65`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/apps/server/src/provider/builtInDrivers.ts#L55-L65). Copilot and Gemini CLI through ACP: [`docs/providers/harnesses.md:13`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/providers/harnesses.md#L13) |
| Gemini with a Gemini API key or Vertex AI, not a personal Google plan | Vertex AI with Application Default Credentials, verified October 17, 2026: [`docs/studio/copilot-and-grok.md:39-53`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/studio/copilot-and-grok.md#L39-L53). Google stopped serving Gemini CLI to personal Google accounts, Google AI Pro and Ultra on June 18, 2026: https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli. Antigravity terms, clause 6, call third-party tools on its sign-in a breach: https://antigravity.google/terms (read November 23, 2026). |
| A thread moves to another provider, by rule at a limit | [`README.md:65`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/README.md#L65) ("a per-project rule moves the thread to another provider with its recent history, waits for the reset, or asks you") |
| Selected messages, not a summary | "A handoff is a budgeted selection, not an agent-written summary." [`docs/user/portable-handoffs.md:30-31`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/user/portable-handoffs.md#L30-L31); code [`apps/server/src/orchestration-v2/ContextHandoffService.ts:456-470`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/apps/server/src/orchestration-v2/ContextHandoffService.ts#L456-L470) |
| Platforms | [`README.md:112`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/README.md#L112) (Apple silicon macOS 13+, Windows 10 and 11, Linux; no Intel Mac) |
| A page is one HTML file you can save | "from there you can view its source or save it" [`docs/user/html-renders.md:5`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/user/html-renders.md#L5); stored as `<attachmentId>.html` with local images inlined, [`apps/server/src/htmlRender/HtmlRender.ts:647-653`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/apps/server/src/htmlRender/HtmlRender.ts#L647-L653); download button [`apps/web/src/components/chat/ThreadArtifacts.tsx:933-941`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/apps/web/src/components/chat/ThreadArtifacts.tsx#L933-L941) |
| A page starts no agent turn | The page channel offers only notify, tray, always-on-top, shortcuts, open-file and copy-path: [`apps/desktop/src/artifactApps/ArtifactAppPowerService.ts:284-339`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/apps/desktop/src/artifactApps/ArtifactAppPowerService.ts#L284-L339) |
| Installed page: launcher, needs the app and the thread | "the page always comes from the thread" [`packages/contracts/src/artifactApps.ts:7-10`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/packages/contracts/src/artifactApps.ts#L7-L10); "If SpecWithCode is not running, the loader starts it first." [`docs/studio/installed-pages.md:67`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/studio/installed-pages.md#L67); "Its machine may be offline, or the thread was deleted." [`apps/web/src/components/artifactApps/ArtifactAppView.tsx:446-448`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/apps/web/src/components/artifactApps/ArtifactAppView.tsx#L446-L448) |
| Page size | 512,000 characters inline, 25 MiB by path, 10 MiB per image: [`apps/server/src/mcp/toolkits/html/tools.ts:21,27`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/apps/server/src/mcp/toolkits/html/tools.ts#L21-L27), [`apps/server/src/htmlRender/HtmlRender.ts:50-51`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/apps/server/src/htmlRender/HtmlRender.ts#L50-L51) |
| Desktop powers, asked per version | [`packages/contracts/src/artifactApps.ts:79-84`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/packages/contracts/src/artifactApps.ts#L79-L84); a SpecWithCode product decision |
| Pages cannot call agents or connectors, or run programs, yet | A SpecWithCode product decision: full computer access and pages calling agents or connectors are held |

**Not tested:** an installed page with the network off. The page is a local file served by the local app, so nothing in the design needs the internet for a page published on the same machine. Nobody has turned Wi-Fi off and tried. The explainer says "not yet tested", and video S1 depends on this test.

## Section 3: still tied

| Claim | Source |
|---|---|
| What a provider switch drops | "A handoff does not copy the outgoing provider's reasoning, tool-call state, or attachments." [`docs/user/portable-handoffs.md:25-26`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/user/portable-handoffs.md#L25-L26); default cap 16,000 tokens [`apps/server/src/orchestration-v2/ContextHandoffBudget.ts:18-23`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/apps/server/src/orchestration-v2/ContextHandoffBudget.ts#L18-L23) |
| Between two Claude accounts, the native session is resumed when its transcript is found, else the budgeted handoff | [`docs/user/portable-handoffs.md:35-38`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/user/portable-handoffs.md#L35-L38) |
| History in SQLite, no thread export | [`README.md:138`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/README.md#L138), [`apps/server/src/config.ts:169`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/apps/server/src/config.ts#L169); no thread export found in UI strings, CLI docs or a source search on November 30, 2026; reading is through `specweave-studio db query` ([`docs/operations/live-database.md:13-14`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/operations/live-database.md#L13-L14)) |
| Deleting a thread deletes its pages | [`docs/user/html-renders.md:7`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/user/html-renders.md#L7) |
| Connect: Clerk plus a relay on Cloudflare, optional, self-hostable | [`docs/internals/studio-connect.md:3-6`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/internals/studio-connect.md#L3-L6), [`docs/operations/connect-setup.md:14`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/operations/connect-setup.md#L14), [`docs/user/remote-access.md:40-41`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/user/remote-access.md#L40-L41) |
| Phone notifications need Connect | [`docs/user/mobile-notifications.md:13`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/user/mobile-notifications.md#L13) |
| Crash reports on by default, to `relay.spec-weave.com` | [`docs/user/telemetry.md:29-31,59`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/user/telemetry.md#L29-L59) |
| Updates from GitHub releases | [`docs/studio/updates.md:3`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/studio/updates.md#L3) |
| Workflows and Ultracode are Claude Code only | [`docs/studio/claude-workflows.md:11,21`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/docs/studio/claude-workflows.md#L11-L21) |
| Cursor and Antigravity have no recorded project run | [`README.md:180`](https://github.com/anton-abyzov/specwithcode/blob/d286d06167a470bdec86db2f9f6b728076a45931/README.md#L180) |
| SpecWeave plugin hooks and team launcher are Claude Code only | [`docs-site/docs/integrations/generic-ai-tools.md:79-82`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/docs-site/docs/integrations/generic-ai-tools.md#L79-L82) |
| `specweave review` names Codex and Claude | [`src/core/review/reviewer.ts:25,29`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/src/core/review/reviewer.ts#L25-L29) |
| npm and Node | [`package.json:88`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/package.json#L88), [`README.md:22`](https://github.com/anton-abyzov/specweave/blob/be74fad0a236690b2f98bfa285ca5a5af0912f6f/README.md#L22) |
