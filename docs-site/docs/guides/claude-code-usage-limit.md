---
title: "Claude Code usage limit reached: what to do next"
description: "Hit the Claude Code usage limit? How the five-hour and weekly windows work, how to check what is left, and how to keep working in Codex or another account."
slug: /guides/claude-code-usage-limit
keywords: [claude code usage limit, claude code limit reached, claude code weekly limit, claude usage limit reached, claude code 5 hour limit, claude code rate limit, what to do when claude code runs out, claude code out of tokens]
---

# Claude Code usage limit reached: what to do next

You are halfway through a task, Claude Code says you have hit your usage limit, and the reset is hours or days away. This page explains how the limits work, how to see one coming, and the four ways to keep going. The last one, handing the task to another tool or account, is the one that doesn't cost you money or time.

## How the limits work

On a Pro, Max or Ultra plan, Claude Code shares its allowance with Claude in the browser and the desktop app. Two limits apply at the same time:

| Limit | What it is | When it resets |
|---|---|---|
| **Session window** | A rolling five-hour window that starts with your first message | Five hours after it started |
| **Weekly limit** | A seven-day cap on total use, with a separate cap for the largest models on some plans | Seven days after the week started |

Max gives 5x the Pro allowance in both windows. Ultra gives 10x the Pro allowance each week and, once Anthropic verifies the account, has no five-hour limit; newer Ultra accounts keep the five-hour limit until they are verified ([pricing](https://claude.com/pricing), [usage limits](https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work)). The weekly limit applies on every plan. Anthropic renamed Max 5x to Max and Max 20x to Ultra on 30 October 2026; prices stayed at $100 and $200. Long agentic sessions use far more than chat: every tool call sends the conversation, your `CLAUDE.md`, and the definitions of every connected MCP tool again. Starting a new conversation doesn't reset either window.

Anthropic adjusts the exact numbers from time to time, so check the [Claude help center](https://support.claude.com) for the current ones. Codex on a ChatGPT plan has its own limits, a five-hour window on Plus and weekly limits that may also apply; see [Codex usage limit reached](/docs/guides/codex-usage-limit/).

## See it coming

- **`/usage`** inside Claude Code shows your session and weekly bars and when each one resets. **`/status`** gives a quick snapshot.
- **Settings > Usage** on claude.ai shows the same bars.
- **A status line** can show the percentage all the time. `specweave statusline` does this, and it is what SpecWeave's automatic handoff reads (below).

Claude Code also warns you when you are close to a limit. That warning is the moment to act, because once the limit is reached the session stops mid-step and anything it hasn't written down stays in Claude Code's own transcript files, which the next tool does not pick up by itself and which are not there at all on another machine or account.

## Your options when the limit hits

### 1. Wait for the reset

Free, and fine if the reset is an hour away. Less fine on a weekly limit with five days to go. Before you stop, ask Claude to write down where it is, or the next session (yours, after the reset) starts from a summary of a summary.

### 2. Pay for more

Paid plans can turn on extra usage billed at API rates, or you can point Claude Code at an API key. You keep the same session, at a price. A bigger plan raises the ceiling for next time.

### 3. Use a smaller model

Switching to a smaller model with `/model` can get you past a limit that applies only to the largest models. It doesn't give you a fresh session window, and the smaller model may not finish the hard part of the task.

### 4. Hand the task to another tool or account

If you also have Codex, Grok Build, Gemini CLI or a second Claude account, the fastest way to keep working is to continue there. The problem is that none of them picks up Claude Code's session by itself. Codex can [import a recent local chat](https://learn.chatgpt.com/docs/import) with `/import`, but only on the computer that holds the chat, and a chat is not a record of which tasks were actually finished. A summary copied by hand easily drops the decisions you made, and on another machine your uncommitted edits are missing too.

[SpecWeave](/docs/overview/introduction/) fixes that by keeping the state of the work in git:

```bash
specweave handoff --reason "out of usage"
```

`handoff` releases your task claims, writes `handoff.md` with where you stopped and what comes next, and pushes your branch and a snapshot of your uncommitted edits. In the other tool, from the same repository:

```bash
specweave pickup
```

`pickup` applies your edits and prints the next task with its acceptance criteria, its test command, notes and the project memory. You can also just say "hand off" in Claude Code and "pick up" in Codex; the instruction file SpecWeave installs tells every agent what those words mean.

The step-by-step version is [Switch from Claude Code to Codex without losing your place](/docs/guides/switch-claude-code-to-codex/).

## Hand off before the limit, automatically

On your own machine, SpecWeave can watch the limit for you:

```bash
specweave auto-handoff on                 # heads-up at 95% of the five-hour or weekly window
specweave auto-handoff on --mode enforce  # or stop and hand off there
specweave auto-handoff on --at 90         # or pick your own threshold
specweave auto-handoff status
```

In Claude Code it reads the five-hour and weekly usage from the status line. In Codex it reads the rate limits Codex writes to its session log. When the fullest window crosses the threshold, a Stop hook has the agent tell you once per window that a handoff is available and keeps working; with `--mode enforce` it has the agent run `specweave handoff` and tells you to say "pick up" in the next tool. When the limit resets within 30 minutes it stays quiet, since waiting is cheaper than moving. Under the threshold it adds nothing to your conversation.

When Claude Code stops on the limit, a second hook writes the handoff itself, without the model, so your latest edits are still pushed. The threshold check needs a terminal session: the desktop app, Remote Control and `claude -p` run no status line, so there the limit hook is what hands off.

Cloud sessions (Claude Code on the web, Projects threads, Codex cloud tasks) have no status line or user hooks. There, the agent hands off when Claude Code warns that the limit is near, or when you say "hand off". [Auto-handoff rules](/docs/guides/auto-handoff/) has the details for each tool.

## Make the allowance last longer

- **Keep the instruction file short.** Everything in `CLAUDE.md` is sent with every request. SpecWeave's `AGENTS.md` is about 760 tokens, and `CLAUDE.md` only imports it. See [AGENTS.md vs CLAUDE.md](/docs/guides/agents-md-vs-claude-md/).
- **Disconnect MCP servers you aren't using.** Their tool definitions are sent every time.
- **Work from a written spec.** A short `spec.md` with acceptance criteria means fewer rounds of "that's not what I meant".
- **Compact at 400K on 1M-context models.** Each message resends the conversation so far. Claude Code 2.1.334 starts summarizing near 400K by default on most current 1M models (rolling out); older versions wait until about 967K. The [change](https://x.com/lydiahallie/status/2127937350835806672) was announced on December 1, 2026. `specweave autocompact on` (or `/autocompact 400k`) sets 400K on any version, unless the project or `CLAUDE_CODE_AUTO_COMPACT_WINDOW` sets another window; `specweave autocompact status` shows which one applies. A project made with `specweave init` sets 400K itself, and there `/autocompact 1m` alone does not bring back the full 1M: use `specweave autocompact on --local --at 1m`. See [Auto-compact at 400K](/docs/guides/claude-code-auto-compact/).
- **Start a fresh session per task.** A long transcript makes every later step more expensive. With the task state in the repository, a new session needs one `specweave pickup` to catch up.

:::tip Prefer a desktop app?
[Persi](https://persi.dev/) is a free, open-source (MIT) desktop app that runs Claude Code and Codex side by side. When one subscription hits its limit, the thread continues on another signed-in provider by default. [Continue a Claude Code task in Codex](https://persi.dev/guides/continue-claude-code-in-codex/) compares that with doing it by hand and with Codex `/import`. Watch [Keep working when a provider runs out](/tutorials/provider-runs-out/).
:::

## Common questions

**Does starting a new chat reset the Claude Code limit?** No. Both the five-hour window and the weekly limit count all your use, across Claude Code and Claude in the browser.

**Can Codex continue my Claude Code session?** Yes, but not by itself. On the same computer, `/import` in Codex brings in a recent Claude Code chat ([OpenAI's import guide](https://learn.chatgpt.com/docs/import)). It does not move uncommitted edits to another machine. With SpecWeave, the spec, the task state, a handoff note and your uncommitted edits go through git, and `specweave pickup` in Codex continues from there.

**Does it work with a second Claude account instead of Codex?** Yes. Project memory in Claude Code stays with one account, so a second account starts cold without a handoff. `specweave pickup` gives it the same starting point Codex would get.

**Do I need the SpecWeave CLI?** For automatic handoff, yes. For a manual one, the self-contained skill is enough: `npx vskill i handoff`. It needs only `git` and a shell.

## See also

- [Switch from Claude Code to Codex without losing your place](/docs/guides/switch-claude-code-to-codex/)
- [Handoff and pickup](/docs/guides/cross-tool-handoff/)
- [Auto-handoff rules](/docs/guides/auto-handoff/)
- [Auto-compact at 400K](/docs/guides/claude-code-auto-compact/)
- [Codex usage limit reached](/docs/guides/codex-usage-limit/)
- [Claude Code vs Codex: use both](/docs/guides/claude-code-vs-codex/)
- [Spec-driven development tools compared](/docs/compare/spec-driven-development-tools/): OpenSpec, Spec Kit, BMAD, Kiro and SpecWeave
- [Claude Code Projects and threads](/docs/guides/claude-code-projects/)
- [Persi](https://persi.dev/): run several coding agents on your own machines
