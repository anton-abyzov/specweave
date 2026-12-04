---
title: "SpecWithCode vs Orca"
description: "SpecWithCode 1.1.28 and Orca 1.4.290 compared: agents, orchestration, usage limits, other machines, phone, platforms and license."
---

<head>
  <title>SpecWithCode vs Orca</title>
  <meta property="og:title" content="SpecWithCode vs Orca" />
  <meta name="twitter:title" content="SpecWithCode vs Orca" />
  <meta property="og:site_name" content="SpecWithCode" />
  <meta property="og:image" content="https://spec-weave.com/img/studio/og-specwithcode.jpg?v=icon-20261115" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:image" content="https://spec-weave.com/img/studio/og-specwithcode.jpg?v=icon-20261115" />
</head>

# SpecWithCode vs Orca

**SpecWithCode: the app that finishes the job.**

**Last verified: December 4, 2026.** This page compares SpecWithCode 1.1.28 with Orca 1.4.290, released the same day. Every statement about Orca links to its own README, docs or source at the `v1.4.290` tag, or to orca.dev, re-read on that date. Both products change quickly, so follow the links for the current state. SpecWithCode is our product, so read this page with that in mind.

## In short

Orca describes itself as a desktop IDE for running several AI coding agents side by side, each task in its own git worktree with its own terminal and browser tab ([what is Orca](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/index.mdx)). It works with any agent that runs in a terminal ([README](https://github.com/stablyai/orca/blob/v1.4.290/README.md)) and had 155,800 GitHub stars on December 4, 2026 ([repo](https://github.com/stablyai/orca)). SpecWithCode is a desktop app over the agents' own harnesses, with a standing coordinator per project, continuation of a limited thread on another signed-in provider when the project's rule allows it, and plans kept as files in git. Pick Orca if you live in terminals and want to run any terminal agent; pick SpecWithCode if you want one coordinator per project and a thread that can continue on another signed-in provider at a limit, when the project's limit rule allows it and that provider has room.

## At a glance

| | SpecWithCode 1.1.28 | Orca 1.4.290 |
|---|---|---|
| **What runs the agent** | Each vendor's own harness. Built in: Codex, Claude Code, Cursor, Grok, Muse Code (preview), OpenCode, Antigravity, Pi, plus any agent from the ACP Registry, such as GitHub Copilot or Gemini CLI ([harnesses](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/providers/harnesses.md)) | The agents' own CLIs in terminals: 34 named in the README "+ any CLI agent" ([README](https://github.com/stablyai/orca/blob/v1.4.290/README.md)). Claude Code and Codex get deep integration, others auto-setup ([supported agents](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/agents/supported.mdx)) |
| **Providers** | The plans you already pay for, through each agent's own sign-in. | "Not a model." Bring your own Claude, Codex or OpenCode subscription ([what is Orca](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/index.mdx)) |
| **Where code runs** | Your own computers | Your desktop by default; SSH targets, self-hosted Orca servers, or per-workspace cloud VMs in your own cloud account. Orca does not sell hosting ([ways to run](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/ways-to-run.mdx)) |
| **Coordinator** | A standing coordinator per project that opens worker threads beside it on any provider or model ([project orchestration](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/project-orchestration.md)) | Orchestration Runs with a coordinator inbox, tasks, workers on any enabled agent and decision gates, behind Settings, Experimental ([orchestration](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/cli/orchestration.mdx)). Bots have a name, purpose, memory and automations and live on one computer; they hand code changes to Claude Code or Codex workers ([bots](https://orca.dev/docs/bots)) |
| **Usage limits** | A rule per project: Switch automatically (default), Offer the fallback, or Wait for the reset. Switching needs another provider signed in that is not full, or a chosen fallback model. A limit that resets within the project's wait window (30 minutes by default) is waited out on the same provider ([usage](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/usage.md)) | A setting continues chats automatically when a usage limit resets ([settings source](https://github.com/stablyai/orca/blob/v1.4.290/src/renderer/src/components/settings/chat/chat-behavior-search.ts)). Claude and Codex accounts hot-swap; "Orca does not pool quota across accounts" ([hot-swap](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/agents/codex-hot-swap.mdx)). Status-bar usage for 9 providers ([usage tracking](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/agents/usage-tracking.mdx)) |
| **Other machines** | A thread can move to another machine you own by a checked handoff of the conversation ([portable handoffs](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/portable-handoffs.md)) | Pick an SSH host, Orca server or cloud recipe under Run on when you create a worktree ([ways to run](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/ways-to-run.mdx)). Hand off to agent starts a fresh session with a bounded handoff prompt ([Codex](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/agents/codex.mdx)) |
| **Phone** | iPhone and iPad app on the App Store; Android app on Google Play (version 0.2.2 from November 5, 2026, behind the iPhone app). Push needs a Connect account ([notifications](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/mobile-notifications.md)) | iOS and Android companion, in beta; Chat UI on mobile shows permissions and questions. Sign-in is needed for Orca Relay only ([mobile](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/mobile.mdx)) |
| **Platforms and signing** | macOS 13+ on Apple silicon, signed and notarized, no Intel build; Windows 10 and 11 (x64, arm64), Authenticode-signed; Linux x64 and arm64 AppImage and `.deb` with detached GPG signatures. No hosted web app ([install](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/install.md)) | macOS Apple silicon and Intel, Windows, Linux AppImage; Windows code signing through SignPath ([README](https://github.com/stablyai/orca/blob/v1.4.290/README.md)) |
| **License and price** | MIT ([LICENSE](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/LICENSE)); free, no account needed for the app. | MIT, "free and open source" ([README](https://github.com/stablyai/orca/blob/v1.4.290/README.md), [LICENSE](https://github.com/stablyai/orca/blob/v1.4.290/LICENSE)); sign-in optional by default ([managed configuration](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/managed-configuration.mdx)) |
| **Community** | 29 GitHub stars and 5 forks on December 4, 2026 ([repo](https://github.com/anton-abyzov/specwithcode)) | 155,800 GitHub stars and 10,001 forks on December 4, 2026 ([repo](https://github.com/stablyai/orca)) |

## Where Orca is the better pick

- **Any terminal agent.** If it runs in a terminal, Orca can run it; the README names 34 agents, from Amp and Cline to Qwen Code and Rovo Dev ([README](https://github.com/stablyai/orca/blob/v1.4.290/README.md)). SpecWithCode covers its built-in drivers plus ACP agents.
- **Intel Macs and computer use beyond the Mac.** Orca ships a macOS Intel build ([README](https://github.com/stablyai/orca/blob/v1.4.290/README.md)), and its computer use (beta) ships native helpers per platform ([computer use](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/cli/computer-use.mdx)). SpecWithCode has no Intel build, and its computer use is macOS only.
- **Pull request workflow.** Orca links worktrees to pull requests on GitHub, GitLab, Bitbucket, Azure DevOps and Gitea, with GitHub auto-merge and stacked pull requests ([GitHub review](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/review/github.mdx)), and line notes on AI diffs go back to the agent you pick ([annotate AI diff](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/review/annotate-ai-diff.mdx)).
- **Bots in Slack, Linear and GitHub.** Ask a bot there to fix a bug and come back to a tested pull request, running on your own Claude Code or Codex ([README](https://github.com/stablyai/orca/blob/v1.4.290/README.md)); Slack, GitHub and Linear need an Orca sign-in ([bots](https://orca.dev/docs/bots)). SpecWithCode has a Telegram bot to a project's coordinator, text only ([Telegram](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/telegram-channel.md)), and no Slack, Linear or GitHub bot.
- **Plugins and community.** A plugin catalog adds themes, editors, languages and panels ([README](https://github.com/stablyai/orca/blob/v1.4.290/README.md)), and its community is far larger than ours (counts above). SpecWithCode has no plugin marketplace.
- **Control from the shell.** Orca's `orca` CLI can create worktrees, start and message agents and drive the browser ([CLI source](https://github.com/stablyai/orca/tree/v1.4.290/src/cli/specs)). SpecWithCode's CLI has no thread or worktree commands; agents inside the app use its MCP tools.

## Where SpecWithCode is the better pick

- **A coordinator that belongs to the project.** Each project keeps one coordinator thread that opens workers on any provider or model ([project orchestration](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/project-orchestration.md)). Orca's orchestration sits behind an Experimental switch ([orchestration](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/cli/orchestration.mdx)), and its bots live on one computer ([bots](https://orca.dev/docs/bots)).
- **Continuing on another provider, not only after the reset.** Under the project's Switch automatically rule, a limited turn continues on the fallback model or on another signed-in provider that is not full, unless the limit resets within the project's wait window (30 minutes by default), with a budgeted slice of the history ([usage](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/usage.md), [portable handoffs](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/portable-handoffs.md)). That is how you get more out of the plans you already pay for. Orca's setting continues the chat when the limit resets ([settings source](https://github.com/stablyai/orca/blob/v1.4.290/src/renderer/src/components/settings/chat/chat-behavior-search.ts)).
- **Plans and evidence in git.** With SpecWeave set up in a project (one press), each plan is a `spec.md` and task ledger in the repository ([plans and board](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/plans-and-board.md)). We found no plan or proof of done stored in git in Orca's docs; its orchestration tasks carry a spec, dependencies and status ([orchestration](https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/cli/orchestration.mdx)).
- **Review by another model family.** By hand from the thread menu, or automatically when a plan finishes (off by default), and a reviewer from the author's model family is refused when the app can tell which family wrote the work ([adversarial review](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/adversarial-review.md)).
- **Moving a thread between your machines.** A thread moves to another machine by a checked handoff of the conversation ([portable handoffs](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/portable-handoffs.md)). In Orca's docs you choose the machine when you create a worktree.

Gaps to weigh on our side: Cursor and Antigravity have no recorded project run yet, Muse Code is a preview, the Android app lags the iPhone app, and Linux builds carry GPG signatures only.

## Also in SpecWithCode

Editable sheets, whiteboards, forms, docs and designs are built in and kept on an Artifacts shelf. Orca has artifact features of its own; this page does not compare them.

## Try it

On an Apple silicon Mac:

```bash
curl -fsSL https://specwithcode.com/install.sh | bash
```

For Windows and Linux, use the [download page](/code/download/). The source is at [github.com/anton-abyzov/specwithcode](https://github.com/anton-abyzov/specwithcode).

## Sources

All read on December 4, 2026.

Orca (tag `v1.4.290`, released December 4, 2026):

- https://github.com/stablyai/orca/releases/tag/v1.4.290
- https://github.com/stablyai/orca/blob/v1.4.290/README.md
- https://github.com/stablyai/orca/blob/v1.4.290/LICENSE
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/index.mdx
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/agents/supported.mdx
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/agents/codex.mdx
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/agents/codex-hot-swap.mdx
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/agents/usage-tracking.mdx
- https://github.com/stablyai/orca/blob/v1.4.290/src/renderer/src/components/settings/chat/chat-behavior-search.ts
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/cli/orchestration.mdx
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/cli/computer-use.mdx
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/ways-to-run.mdx
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/mobile.mdx
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/review/github.mdx
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/review/annotate-ai-diff.mdx
- https://github.com/stablyai/orca/blob/v1.4.290/docs/site/content/docs/managed-configuration.mdx
- https://orca.dev/docs/bots
- https://github.com/stablyai/orca (star and fork counts)
- https://github.com/stablyai/orca/tree/v1.4.290/src/cli/specs

SpecWithCode (tag `v1.1.28`, released December 4, 2026):

- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/providers/harnesses.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/project-orchestration.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/usage.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/portable-handoffs.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/mobile-notifications.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/install.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/plans-and-board.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/adversarial-review.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/telegram-channel.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/LICENSE
- https://github.com/anton-abyzov/specwithcode (star and fork counts)
