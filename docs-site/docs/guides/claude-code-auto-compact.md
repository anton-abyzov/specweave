---
title: "Claude Code auto-compact: 400K, and how to keep the full 1M"
description: "Claude Code 2.1.334 starts compacting most current 1M-context models near 400K by default, as the change rolls out. What SpecWeave and SpecWithCode already set, why /autocompact 1m does not lift a project's window, and the command that does. Codex keeps its own compaction."
slug: /guides/claude-code-auto-compact
keywords: [claude code autocompact, claude code auto compact, /autocompact, /autocompact 1m, autoCompactWindow, claude code 400k auto-compact default, claude code 1m context usage, claude code compaction usage, claude code context window cost]
---

# Claude Code auto-compact: compact at 400K

Auto-compact replaces your whole conversation with a short summary when it gets
long. Until it runs, every message you send carries the whole conversation so far.
Most of that is read from the prompt cache, which is much cheaper than fresh input,
but it still counts toward your five-hour and weekly usage.

On a 1M-context model Claude Code used to wait until about 967K tokens before it
compacted, so the last stretch of a long session sent close to a million tokens
with every message. Compacting at 400K keeps each message under half that.
Lydia Hallie of the Claude Code team
[explained this](https://x.com/lydiahallie/status/2108624109538291901) in
October 2026 and recommended `/autocompact 400k`.

## Claude Code's own default is now near 400K

On December 1, 2026 she
[announced](https://x.com/lydiahallie/status/2127937350835806672) that 400K
auto-compact is rolling out as the default for most 1M models, and that
`/autocompact 1m` or `/config` keeps the full 1M window. It ships in Claude Code
2.1.334. The [docs](https://code.claude.com/docs/en/model-config) list the Fable
models, Sonnet 5 and later, Haiku 5.5, and Opus 4.7 and later, and put the
compaction itself at about 367K tokens on the 400K window.

Some sessions still run past 400K by default:

- Claude Code older than 2.1.334, and accounts the rollout has not reached yet,
  keep the 1M window;
- scheduled tasks in Claude Desktop and in the cloud, and self-hosted
  environments, use 1M;
- a conversation you resume when it is already past 400K uses 1M until it compacts;
- sessions whose system prompt, tools and instructions take more than about 180K
  tokens per request get a raised window for that conversation;
- Opus 4.6 and Sonnet 4.6 with `[1m]` are not in the list above and compact at
  their context limit.

A window you set yourself holds in all of these, which is why SpecWeave keeps
setting one.

## What SpecWeave sets

| Where | What |
|---|---|
| `specweave init` | Writes `"autoCompactWindow": 400000` to the new project's `.claude/settings.json`. It is committed, so teammates and cloud sessions get it too. |
| `specweave autocompact on` | Writes the same to `~/.claude/settings.json`, for every project on this machine. `--at 600k` picks another window; `--project` writes the project file instead; `--local` writes `.claude/settings.local.json`, which is yours alone and outranks the project file. |
| `specweave autocompact off` | Removes the window from that file, so Claude Code picks its own again. |
| `specweave autocompact status` | Shows the window Claude Code will use and the file or variable it comes from, the per-model values in force with their files, the per-model values a different window replaces, and Codex's cap. |
| SpecWithCode | Starts Claude sessions with a 400K window. Change it per Claude provider instance under **Auto-compact after**: `1000000` keeps the full 1M, `auto` leaves it to Claude Code. |

Claude Code compacts at the smaller of the setting and the model's context window,
so 400K changes nothing on 200K models. It only acts on the 1M-context models,
which is where the cost builds up.

## How Claude Code picks the window

- `CLAUDE_CODE_AUTO_COMPACT_WINDOW` in the environment wins over every file. A
  settings file can set it too, under `env`, and that beats the shell's value.
- Otherwise settings files apply in order: `~/.claude/settings.json`, then the
  project's `.claude/settings.json`, then `.claude/settings.local.json`.
- `/autocompact` saves a per-model value under `modelSettings` in your settings.
  In the same file it beats the top-level `autoCompactWindow`, but a higher file
  that sets the top-level value replaces it. A per-model value in a higher file
  stays in force for that model.

So a project's 400K overrides a personal `/autocompact` saved in your user
settings.

## Keep the full 1M window

Outside a SpecWeave project, `/autocompact 1m` or the Auto-compact window row in
`/config` is all it takes.

In a project where `specweave init` wrote 400K, `/autocompact 1m` saves your
choice but does not apply it. Claude Code answers:

```text
Auto-compact window for Opus 5.5 set to 1m tokens, but a higher-priority override is active (400k tokens)
```

Pick the one that fits:

| You want | Run |
|---|---|
| 1M for yourself in this project, for every model without its own value in the local file | `specweave autocompact on --local --at 1m` |
| 1M for everyone in this project | `specweave autocompact on --project --at 1m` |
| No window from the project, so each person's `/autocompact` applies | `specweave autocompact off --project` |

`--local` writes `.claude/settings.local.json`. Keep that file out of Git; the
command tells you when it is tracked or not ignored.

Two things still outrank that window: `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, from
the shell or from the `env` block of a settings file, and a value set for one
model in the local file itself. Every `on` reports the write and then what
Claude Code will actually use, so a write that is not in force says so and names
what decides. `specweave autocompact status` lists each per-model value that is
set but replaced by a different window, the file it is in and what replaces it.
For a value you saved with `/autocompact` it prints a command only when that one
command would put the value back in force; behind a second override, or while
the variable is set to a value it does not read, it prints none.

In SpecWithCode, set **Auto-compact after** to `1000000` on the Claude provider.
The app passes its window with each session, so `/autocompact` does not change it
there either.

## When to pick a larger window

Compacting more often means more of the session lives in a summary rather than
verbatim. For a long investigation where the exact earlier output matters, use
`specweave autocompact on --at 700k` or `/autocompact` for that model. Valid
windows run from 100K to 1M. If you rarely reach your usage limits, keeping 1M
is a fine choice.

`--at` takes `700k`, `1m` or a full token count. `/autocompact 700` means 700K,
but `CLAUDE_CODE_AUTO_COMPACT_WINDOW=700` means 700 tokens, which Claude Code
raises to its 100K minimum; write `700k` or `700000` there.

`specweave autocompact status` reads the variable in those two forms only: a
whole token count, or a size with `k` or `m` such as `700k`, `1m` or `0.5m`, up
to a billion tokens. Claude Code also accepts looser spellings, each by its own
rule (`250 000` is 250K, `0.5junkm` is 500K), and ignores some values, such as
`0.00000001` or a number of 2^53 and up. For any other value `status` shows it,
says it cannot tell which window is in force, and points you to `/autocompact`
in Claude Code, which reports the window it is using. It says nothing about your
settings files in that case and offers no command, because whether they apply
depends on how Claude Code takes the value.

## Compaction and handoffs

Compaction does not lose your SpecWeave place. The SessionStart hook runs again
after every compaction and puts the compact pickup (open increment, next task,
its acceptance criteria) back into the conversation. With `specweave auto-handoff
on`, the latest local checkpoint is at most five minutes old whenever a limit hits.

## Codex

Codex compacts on its own schedule from the model's window, and SpecWeave leaves
it alone. To cap it, set `model_auto_compact_token_limit` in
`~/.codex/config.toml`; `specweave autocompact status` shows the value.

## See also

- [Usage limit reached](/docs/guides/claude-code-usage-limit/)
- [Auto-handoff rules](/docs/guides/auto-handoff/)
