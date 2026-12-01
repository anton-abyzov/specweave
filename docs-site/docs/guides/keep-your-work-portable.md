---
title: "Keep Claude Code. Keep your work portable."
description: "What carries over when you change coding agents, what SpecWeave and SpecWithCode keep portable, and what is still tied to a vendor. Every claim is sourced."
slug: /guides/keep-your-work-portable
keywords: [claude code lock-in, claude code portability, move work between coding agents, claude apps offline, claude code transcripts export, specweave handoff, specwithcode]
---

# Keep Claude Code. Keep your work portable.

*What carries over between agents, and what is still tied to a vendor. Checked against Anthropic's documentation, SpecWithCode 1.1.4 and SpecWeave 3.1.22 on November 30, 2026.*

**The short answer.** With SpecWeave, the plan and the task record are two plain files you can commit to your own git repository, so you can hand them to the next agent, and `specweave pickup` prints where to continue. With SpecWithCode, the same thread can run on the Claude or ChatGPT plan you already pay for, or on another provider with your own account or API key, on your own machines (Apple silicon Mac, Windows, Linux). Hosted models still need your own accounts, and SpecWithCode's chat history has no export yet; this page says exactly where.

Every line below has its source in [the evidence page](/docs/guides/keep-your-work-portable-evidence), with an exact quote or a file and line for each claim.

## 1. Models, transcripts and usage in Claude Code

Claude Code is a good tool and most of what you make with it is already yours: the code is in your repository, and it can read open formats (`AGENTS.md`, Agent Skills, MCP). Three things are worth knowing before a handoff.

| What | What the docs say |
|---|---|
| **The models** | Anthropic doesn't support routing Claude Code to non-Claude models through a gateway. It can be pointed at another vendor's Anthropic-compatible endpoint (SpecWithCode ships presets for several, including local models), but Anthropic does not support that route. |
| **The session** | By default, Claude Code saves each session's conversation in one file (`~/.claude/projects/<project>/<session-id>.jsonl`). Anthropic says the entry format "is internal to Claude Code and changes between versions". `/export` gives plain text, not something another tool can resume. Claude Code can resume its own native transcript by path. |
| **Usage** | Usage follows the active credential (a Claude plan, an API key or a cloud provider). |

**Claude apps (an artifact installed as an app)** add four more, all from Anthropic's own pages:

| Row | A Claude app |
|---|---|
| Sign-in and network | "You need to be online and signed in to Claude to open an app." |
| Usage | "Building an app, and any requests an app makes to Claude, count toward your plan's usage limits." |
| Tie to the hosted artifact | If the artifact is deleted or taken down, "Claude usually offers to uninstall the app when you open it." |
| File size | "Each file can be up to 20 MB (2 MB for SVG images), and an artifact can hold up to 5000 files and 1 GB in total." Stored data is capped at 100 MB. |

## 2. What SpecWeave and SpecWithCode keep portable

### The record: two plain files in git (SpecWeave, MIT)

A unit of work is one folder in your repository:

```
.specweave/increments/0042-rate-limit/
  spec.md        the problem, the scope, the acceptance criteria, the tasks (Markdown)
  ledger.jsonl   who claimed which task, what was done, where to find the evidence (one JSON object per line)
  metadata.json  status
  reports/       evidence you choose to keep
```

One ledger line looks like this:

```json
{"t":"T-01","e":"claim","by":"codex@laptop","at":"2026-11-30T15:04:05Z"}
```

- **No service, database or account.** The CLI reads and appends to these files. SpecWeave keeps the plan and task record here; your code and other deliverables stay where they are.
- **Any agent that reads files and runs shell commands can read it; `specweave pickup` prints the next task.** `specweave init` writes `AGENTS.md` and a `CLAUDE.md` that imports it. Codex reads `AGENTS.md` directly. For Gemini CLI, add `AGENTS.md` to `context.fileName`.
- **Handoff is git.** `specweave handoff` pushes the state to your own git remote; `specweave pickup` on another tool, account or machine prints where to continue. The handoff uses your git remote and requires no SpecWeave-hosted service.

### The runner: your plans, your machines (SpecWithCode, MIT)

- **Open source (MIT). No account.** It sells no inference and adds no markup; each agent signs in with your own account.
- **Several agents in one window:** Claude Code, ChatGPT Codex, Cursor, Grok, OpenCode and more, plus GitHub Copilot and Gemini CLI (with a Gemini API key or Vertex AI) through the Agent Client Protocol.
- **A thread can move to another provider** you are signed in to, by hand or by a per-project rule when a plan reaches its limit. The next provider gets selected messages from the conversation, not a summary.
- **Your own machines:** Apple silicon Mac, Windows, Linux. Work runs where your code and sign-ins already are.
- **A page is one HTML file.** A page an agent builds can be saved from its thread as an HTML file. Whether it works offline depends on what the page loads. Opening the file starts no SpecWithCode agent turn.

### Like for like: an installed app

| | A Claude app | A SpecWithCode page, installed as an app | The same page, saved as a file |
|---|---|---|---|
| Needs a vendor sign-in to open | Yes, Claude | No | No |
| Needs the internet to open | Yes | Not by design; not yet tested with the network off | No, unless the page itself loads something remote |
| Uses plan usage when it runs | When it calls Claude | Opening it starts no agent turn | Opening the file starts no SpecWithCode agent turn |
| Tied to | The hosted artifact | SpecWithCode and the page's thread | Depends on what the page loads |
| Notifications, tray, shortcuts | Yes, each asked first | Yes, asked once per version | No |
| Can call your connectors or an agent | Yes | Not yet | No |
| Can run programs and read your files | Yes, with permission | Not yet | No |

SpecWithCode accepts up to 512,000 characters of inline HTML or a file up to 25 MiB. The published page must fit within 25 MiB after images are inlined.

Claude lets you copy, download or export an artifact's content. Opening the Claude-installed app requires an online Claude sign-in. For this demo, the saved SpecWithCode HTML opens in a browser.

## 3. What is still tied to a vendor

1. **The models and the plans.** Hosted model access is subject to the provider's limits and pricing. SpecWithCode changes which of your accounts a thread runs on. It does not remove the need for an account with access to the model, unless you run an open model yourself through Ollama or LM Studio. Gemini runs in SpecWithCode with a Gemini API key or a Google Cloud project on Vertex AI, not on a personal Google plan: since June 18, 2026 Google no longer serves Gemini CLI to personal Google plans, and Antigravity's terms forbid using its sign-in from third-party tools.
2. **A provider switch loses something.** The next provider gets selected messages from the conversation; the initial history budget defaults to a cap of 16,000 tokens. It does not get the previous model's reasoning, tool-call state or attachments. The rest stays readable through a tool. Between two Claude accounts, SpecWithCode can resume the native session if it finds the transcript.
3. **Chat history lives in SpecWithCode.** Threads are in a SQLite database on your machine. There is no export of a thread to Markdown or JSON today. What you want to keep for good belongs in the increment.
4. **An installed SpecWithCode page is a launcher.** It needs SpecWithCode, and it needs its thread: delete the thread and the page is gone. A page cannot call agents or connectors, or run programs, yet.
5. **Services we run.** Connect (sign-in through Clerk and a relay on Cloudflare) is optional and can be self-hosted, but phone notifications need it. Crash reports are on by default and go to our relay; they can be turned off. Updates come from GitHub releases.
6. **Claude-only features inside SpecWithCode.** Workflows and Ultracode exist only on Claude Code. Cursor and Antigravity workers have no recorded project run yet.
7. **SpecWeave's Claude-first corners.** Its plugin hooks and team launcher work only in Claude Code, `specweave review` names Codex and Claude as reviewers, and it ships through npm and needs Node. A handoff needs a git remote you control.

## The one-line version

The plan and task record can travel in git. A provider switch carries selected messages. Hosted models need an account with access.

## Sources

- Anthropic: [Install an artifact as an app](https://support.claude.com/en/articles/18516354-install-an-artifact-as-an-app), [Install as app](https://claude.com/resources/articles/install-as-app), [What are artifacts](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them), Claude Code docs on [sessions](https://code.claude.com/docs/en/sessions.md), [memory](https://code.claude.com/docs/en/memory.md), [skills](https://code.claude.com/docs/en/skills.md), [LLM gateways](https://code.claude.com/docs/en/llm-gateway.md) and [MCP](https://code.claude.com/docs/en/mcp.md).
- Google: [Gemini CLI to Antigravity CLI notice](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli), [Antigravity terms](https://antigravity.google/terms).
- Evidence for every line: [the evidence page](/docs/guides/keep-your-work-portable-evidence).
- SpecWeave: [github.com/anton-abyzov/specweave](https://github.com/anton-abyzov/specweave) (MIT).
- SpecWithCode: [specwithcode.com](https://specwithcode.com), [github.com/anton-abyzov/specwithcode](https://github.com/anton-abyzov/specwithcode) (MIT).
- The question came from the video "Claude Apps Lock You In. Here's the Way Out" by Mark Kashef, November 29, 2026.

Independent of Anthropic, OpenAI, Google and every other company named here. Not affiliated with or endorsed by them.
