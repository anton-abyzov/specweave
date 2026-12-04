---
title: "SpecWithCode vs the Codex app"
description: "SpecWithCode compared with OpenAI's Codex app in the ChatGPT desktop app: agents, providers, coordination, usage limits, machines, phone and price."
---

<head>
  <title>SpecWithCode vs the Codex app</title>
  <meta property="og:title" content="SpecWithCode vs the Codex app" />
  <meta name="twitter:title" content="SpecWithCode vs the Codex app" />
  <meta property="og:site_name" content="SpecWithCode" />
  <meta property="og:image" content="https://spec-weave.com/img/studio/og-specwithcode.jpg?v=icon-20261115" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:image" content="https://spec-weave.com/img/studio/og-specwithcode.jpg?v=icon-20261115" />
</head>

# SpecWithCode vs the Codex app

**SpecWithCode: the app that finishes the job.**

**Last verified: December 4, 2026.** We compared SpecWithCode 1.1.28 with Codex app 26.1120 (November 23, 2026) and Codex CLI 0.174.0 (December 4, 2026), per OpenAI's [changelog](https://learn.chatgpt.com/docs/changelog). OpenAI's Codex docs now live at learn.chatgpt.com and describe Codex as a mode of the ChatGPT desktop app: on first launch you "Choose ChatGPT or Codex" ([app docs](https://learn.chatgpt.com/docs/app)). Every claim about Codex below links to OpenAI's own docs, read on that date. They change often, so follow the links for the current state. SpecWithCode is our product, so read this page with that in mind.

## In short

The Codex app is OpenAI's own coding agent inside the ChatGPT desktop app, with [worktrees](https://learn.chatgpt.com/docs/environments/git-worktrees) that let several chats run in one project, [subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents), `/review` ([code review](https://learn.chatgpt.com/docs/code-review)), [cloud tasks](https://learn.chatgpt.com/docs/cloud), a [phone client](https://learn.chatgpt.com/docs/remote-connections) and [automations](https://learn.chatgpt.com/docs/automations). OpenAI includes it in the ChatGPT Free, Go, Plus, Pro, Business, Edu and Enterprise plans ([pricing](https://learn.chatgpt.com/docs/pricing)). It runs OpenAI's agent ([app docs](https://learn.chatgpt.com/docs/app)). SpecWithCode is a free, MIT-licensed desktop app that puts several vendors' agents (Codex, Claude Code, GitHub Copilot, Cursor, OpenCode and more) in one window, with a standing coordinator per project. Pick the Codex app if Codex is the only agent you use; look at SpecWithCode if you pay for more than one vendor's plan and want them in one place.

## At a glance

| | SpecWithCode 1.1.28 | Codex app |
|---|---|---|
| **What runs the agent** | Each vendor's own agent. For Codex it uses Codex's own app-server with your ChatGPT plan or existing Codex login | OpenAI's Codex, in Codex mode of the ChatGPT desktop app ([app docs](https://learn.chatgpt.com/docs/app)) |
| **Providers** | Nine built-in drivers (Codex, Claude, Cursor, Grok, Muse, OpenCode, Antigravity, Pi, ACP Registry); GitHub Copilot and Gemini CLI through ACP. Some are previews or have no recorded project run yet | OpenAI models through your ChatGPT account. Codex's `config.toml` reserves built-in provider ids for `ollama`, `lmstudio`, `amazon-bedrock` and `gcp`, and `--oss` runs a local model ([advanced config](https://learn.chatgpt.com/docs/config-file/config-advanced)) |
| **Where code runs** | On your own computers | Your machine, an SSH host, or a cloud task ([remote connections](https://learn.chatgpt.com/docs/remote-connections), [cloud](https://learn.chatgpt.com/docs/cloud)) |
| **Coordinator** | One standing coordinator per project; it starts workers on any signed-in provider and model | No standing per-project coordinator found in the pages we read; a chat can start subagents. The app lists "Coordinate several projects" as keeping "parallel work visible" ([app docs](https://learn.chatgpt.com/docs/app)); subagents are on by default ([subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents)) |
| **Usage limits** | Per-project rule: switch automatically (default), offer the fallback, or wait. A thread continues on another provider only when you have one signed in with room left, the rule allows it, and the limit does not reset within the project's wait window (30 minutes by default); the new provider gets a budgeted slice of the conversation, not the old reasoning or tool state | The running turn can finish; Plus and Pro users can buy credits, and anyone can run extra local chats with an API key at API rates ([pricing](https://learn.chatgpt.com/docs/pricing)) |
| **Other machines** | A thread can be handed to another machine you own (a checked handoff of the conversation, not live process migration) | SSH host projects, and continuing work "from another supported device running the ChatGPT desktop app" ([remote connections](https://learn.chatgpt.com/docs/remote-connections)); cloud tasks "can keep working while your computer is asleep" ([cloud](https://learn.chatgpt.com/docs/cloud)) |
| **Phone** | iPhone and iPad app (App Store) and an Android app (Google Play, behind the iPhone app); push notifications need a Connect account | "You can control a host from ChatGPT on iOS or Android" and "Approve commands and other actions" ([remote connections](https://learn.chatgpt.com/docs/remote-connections)) |
| **Platforms and signing** | macOS 13+ on Apple silicon, signed and notarized (no Intel build); Windows 10 and 11, x64 and arm64, Authenticode-signed; Linux AppImage and `.deb`, x64 and arm64, with GPG signatures only | macOS (Apple silicon download), Windows, and Linux "available in preview" ([app docs](https://learn.chatgpt.com/docs/app), [Linux app](https://learn.chatgpt.com/docs/linux/linux-app)) |
| **License and price** | MIT; free; no account needed for the app. You bring your own provider plans | The Codex CLI is open source ([openai/codex](https://github.com/openai/codex), Apache-2.0); the IDE extension and cloud are "Not open source", and the app is not listed ([open source](https://learn.chatgpt.com/docs/open-source)). Codex is "included in your ChatGPT Free, Go, Plus, Pro, Business, Edu, or Enterprise plan" ([pricing](https://learn.chatgpt.com/docs/pricing)) |
| **Community** | 29 GitHub stars on December 4, 2026; no App Store ratings yet | 137,313 stars on `openai/codex` (the CLI) on December 4, 2026 ([GitHub](https://github.com/openai/codex)) |

## Where the Codex app is the better pick

- **It is OpenAI's own app.** New OpenAI models and Codex features arrive there first, and it lives inside the ChatGPT app you may already have, so there is nothing extra to install.
- **It comes with ChatGPT plans from Free and Go up to Enterprise** ([pricing](https://learn.chatgpt.com/docs/pricing)). SpecWithCode is free too, but it needs a provider plan or key behind it.
- **Work keeps going while your computer sleeps.** Cloud tasks run on OpenAI's side ([cloud](https://learn.chatgpt.com/docs/cloud)). SpecWithCode runs everything on your own machines, so one of them has to stay on.
- **More built-in reach.** Computer use on macOS and Windows in supported regions ([computer use](https://learn.chatgpt.com/docs/computer-use)), and automations that react to Slack channels and GitHub pull requests ([automations](https://learn.chatgpt.com/docs/automations)). SpecWithCode's computer use is macOS only, and its only chat bot is Telegram, text only.
- **A much larger community.** See the stars in the table above; SpecWithCode is a young project with a small community.

## Where SpecWithCode is the better pick

- **Several vendors in one window.** Codex, Claude Code, GitHub Copilot, Cursor, OpenCode and other agents sit side by side, each signed in with its own plan. The Codex app runs OpenAI's agent ([app docs](https://learn.chatgpt.com/docs/app)).
- **A coordinator that mixes providers.** The project coordinator can start one worker on Codex and another on Claude Code, and send review to a model from another family.
- **Get more out of the plans you already pay for.** When one plan hits its limit, a thread can continue on another provider you have signed in, if the project's limit rule allows it and that provider has room.
- **Your own machines.** Code runs on hardware you control, and a thread can be handed to another computer you own.
- **Plan and evidence in git.** With SpecWeave set up, each plan is a `spec.md` and a ledger in your repository.
- **Open source.** The whole app is MIT-licensed, and you can read or change its code.

SpecWithCode sells no inference: Codex usage is billed to you under your own ChatGPT plan or API key. Codex and ChatGPT are OpenAI's products; SpecWithCode is not made or endorsed by OpenAI.

## Also in SpecWithCode

Editable sheets, whiteboards, forms, docs and designs are built in and kept on an Artifacts shelf. The Codex app has artifact features of its own; this page does not compare them.

## Try it

On an Apple silicon Mac:

```bash
curl -fsSL https://specwithcode.com/install.sh | bash
```

For Windows and Linux, see [Download](/code/download/). The source is at [github.com/anton-abyzov/specwithcode](https://github.com/anton-abyzov/specwithcode).

## Sources

All read on December 4, 2026. Every `developers.openai.com/codex/*` page now redirects to `learn.chatgpt.com/docs/*`.

- ChatGPT and Codex desktop app: https://learn.chatgpt.com/docs/app
- Changelog (Codex app 26.1120, Codex CLI 0.174.0): https://learn.chatgpt.com/docs/changelog
- Linux app (preview): https://learn.chatgpt.com/docs/linux/linux-app
- Pricing and usage limits: https://learn.chatgpt.com/docs/pricing
- Remote connections and phone: https://learn.chatgpt.com/docs/remote-connections
- Cloud tasks: https://learn.chatgpt.com/docs/cloud
- Advanced configuration (providers): https://learn.chatgpt.com/docs/config-file/config-advanced
- Subagents: https://learn.chatgpt.com/docs/agent-configuration/subagents
- Git worktrees: https://learn.chatgpt.com/docs/environments/git-worktrees
- Code review: https://learn.chatgpt.com/docs/code-review
- Computer use: https://learn.chatgpt.com/docs/computer-use
- Automations: https://learn.chatgpt.com/docs/automations
- Open source components: https://learn.chatgpt.com/docs/open-source
- Codex CLI repository and stars (GitHub API): https://github.com/openai/codex
- SpecWithCode 1.1.28 release: https://github.com/anton-abyzov/specwithcode/releases/tag/v1.1.28
