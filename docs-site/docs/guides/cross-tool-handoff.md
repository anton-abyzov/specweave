---
title: "Claude Code handoff: continue in any agent"
description: "Claude Code handoff in one command: write handoff.md, push your edits and pick up the same task in Codex, Cursor, OpenCode, Gemini CLI or another account."
---

# Claude Code handoff: continue in Codex or any agent

> **Out of tokens, or want a second opinion from another model? Hand off in one command, pick up in the next tool in one read.**

:::tip Works across tools and accounts
Claude Code (including Projects threads), Codex, Grok Build, Cursor, GitHub Copilot, Gemini CLI, OpenCode and a second Claude subscription all read the same files: `AGENTS.md`, the increment's `spec.md`, its ledger and the handoff. Each tool keeps its own transcript in its own format, and none of them hands it to the next, so SpecWeave keeps what matters in git.
:::

## The problem

Each AI coding tool keeps its transcript in its own format and location, and nothing hands it over for you. Another tool on the same machine could dig through those files, but they are long, tool-specific and not meant as a handoff. On another machine, another account or a cloud session they are not there at all. When you hit a usage limit mid-task, the goal, the decisions and your uncommitted edits stay behind. Claude Code project memory stays with one account, so even a second Claude subscription starts cold.

## Hand off

New to switching? [Switch from Claude Code to Codex without losing your place](/docs/guides/switch-claude-code-to-codex/) is the step-by-step version, and [Claude Code vs Codex](/docs/guides/claude-code-vs-codex) covers what each tool reads and where its session lives.

Tell your agent "hand off", or run:

```bash
specweave handoff                     # the active increment
specweave handoff 0042 --reason "out of tokens" --next "restore on return"
```

`handoff`:

- **Releases your task claims**, so the next tool is not locked out.
- **Writes `handoff.md`** with where you stopped, the next step and repo-relative paths, so it resolves on any machine.
- **Pushes your work to git** when the repo has an `origin` remote: your branch, and a snapshot of your uncommitted edits to a well-known handoff ref and to `wip/<branch>`. Your working tree, index and branch are left as they were.
- **Scrubs secrets** from the free-text fields and the diff before writing anything.
- **Writes an HTML report** of who did what on the increment to `reports/handoff-report.html`. `specweave report` writes it on demand.

`--no-push` keeps the handoff local and `--keep-claims` keeps your claims.

The snapshot refs do not put the increment's files on your branch. With [`git.autoCommitIncrement`](/docs/reference/configuration#git) on, `handoff` first commits that increment's `spec.md`, `ledger.jsonl` and `metadata.json` as `NNNN: handoff` (never `evidence/` or `reports/`), so the branch push carries them and a plain `git pull` elsewhere sees them. When the branch tracks a differently named branch (for example `feat/x` cut from `origin/main`), it skips that commit with a warning rather than let the push land it there, and when earlier `task` auto-commits are all the branch has unpushed, it holds the branch push too (the snapshot refs still go). `--no-commit` skips that commit.

Because the handoff lives in git, a cloud session such as a Claude Code Projects thread or a Codex cloud task sees it the same way your laptop does. There is nothing to copy or paste.

## Pick up

In the next tool, from the project folder:

```bash
specweave pickup
```

`pickup` fetches the last handoff. When your checkout is clean and the history allows it, it fast-forwards your branch and applies the handed-off edits; otherwise it says in plain words what to do and changes nothing. A checkout on the default branch switches to the handed-off branch; any other branch, such as a cloud thread's own, carries on where it is. `--no-apply` only shows what is waiting. Then it prints everything a fresh session needs in one read: the active increment, the next task with the text of its acceptance criteria, its files and test, the branch, notes from other increments, and the project memory index.

The Claude Code SessionStart hook prints the same summary, and `AGENTS.md` tells every other tool to run `pickup` first. In 2.x, resuming meant finding and reading four or five files and pasting a prompt. Now it is one command.

Several handoffs waiting, for example from sessions that each ran out on one machine? `specweave handoff list` shows them newest first, each with a short id (an increment's number such as `0874`, or a worktree's folder name). Say "pick up 0874" or "pick up the studio release" to take a specific one; plain "pick up" takes the newest and lists the rest. [Auto-handoff rules](/docs/guides/auto-handoff/#when-several-sessions-handed-off) has the details.

To leave a message for whoever works on an increment next:

```bash
specweave note "Draft restore works; expiry not started" 0042
```

## Hand off everything at once

Switching subscriptions with a dozen threads in flight is one command:

```bash
specweave handoff --all --reason "switching accounts"
```

It writes `.specweave/handoffs/<date>-INDEX.md` and `index.json` with one row per active increment: tasks done, open acceptance criteria, last activity, what it waits on, and a resume prompt to paste into a new thread. It also scans every nested checkout (registered repositories, `repositories/<org>/<repo>`, and any folder up to three levels down with its own `.git`, whatever its name, skipping dot and dependency folders and symlinks that leave the root) and their worktrees, and lists each one with uncommitted files, unpushed commits or a branch with no remote, with the open PR for that branch when the GitHub CLI is installed. A checkout whose path or branch carries an increment's four-digit id is listed in that increment's row.

`--all` changes nothing else: no claims are released, no ledger events are written, and nothing is committed or pushed in the umbrella or the nested repos. `--dry-run` prints the index instead of writing it.

An increment waits on a person when its ledger has a `wait` line, such as `{"t":"*","e":"wait","by":"claude@mbp","at":"2026-10-03T05:00:00Z","note":"Anton: typed go for the cutover"}`, or its `handoff.md` has a `Waits on:` line. A `wait` with the note `resolved` clears the earlier ones.

On the other side:

```bash
specweave pickup --all
```

prints the newest index with the increments you can act on now first, then the ones waiting on a person, then the checkouts with local-only work. Then `specweave pickup <id>` for the one you start with.

`specweave handoff` never overwrites a `handoff.md` a person wrote (one without the generated `<!-- Doc format v2 -->` marker); the generated doc goes to `handoff.auto.md` beside it. Anything between `<!-- keep -->` and `<!-- /keep -->` in a generated doc survives the next handoff.

## Hand off automatically

On your own machine, SpecWeave can hand off for you before a session runs out:

```bash
specweave auto-handoff on                 # heads-up at 95% of any usage window
specweave auto-handoff on --mode enforce  # or hand off there by itself
specweave auto-handoff on --at 90         # or pick your own threshold
specweave auto-handoff status
specweave auto-handoff off           # restores your previous setup
```

At 95% of the fullest usage window, Claude Code and Codex tell you once that you can say "hand off" (in enforce mode they stop and run `specweave handoff`); when a Claude Code or Grok Build turn hits the limit outright, a hook writes the handoff itself. Then you say "pick up" in the next tool. [Auto-handoff rules](/docs/guides/auto-handoff/) has the details for each tool, including what happens mid-task and in cloud sessions.

## Who holds a task

A task claim records the tool and host that made it, for example `codex@my-laptop`. SpecWeave detects Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot and Grok; set `SPECWEAVE_TOOL` to name anything else. `specweave handoff` releases your claims, so the next tool can claim the same tasks straight away. A claim that was never released expires after the lease (2 hours by default); before that, `specweave task claim <id> --force` takes it over.

## Using it without the CLI

Install the self-contained `handoff` skill so the capability reaches whichever tool you switch to:

```bash
npx vskill i handoff
```

It needs only `git` and a shell. If `specweave` is on your PATH it uses it; otherwise it writes a compatible handoff from your git state and a short interview.

## Cross-tool resume matrix

Every tool stores its session differently. The handoff document is portable across all of them; this table is for optionally recovering a tool's own native transcript.

| Tool | Session storage | Find current session | Native resume command | Export / transferable |
|---|---|---|---|---|
| **Claude Code** | `~/.claude/projects/<munged-cwd>/<uuid>.jsonl` | `ls ~/.claude/projects/<munged-cwd>/` (see munge rule below) | `claude -r <uuid>` | Tool-specific, not a handoff: use the handoff doc |
| **Codex** | `~/.codex/sessions/<uuid>/` | `ls ~/.codex/sessions/` (newest dir) | `codex resume <uuid>` (or `codex resume --last`) | Tool-specific, not a handoff: use the handoff doc |
| **OpenCode** | SQLite-backed session store | `opencode sessions list` | `opencode -s <id>` (long form `opencode --session <id>`) | Tool-specific, not a handoff: use the handoff doc |
| **Gemini CLI** | Tagged saved chats | run `/chat list` inside the session | `/chat resume <tag>` | Tool-specific, not a handoff: use the handoff doc |
| **Antigravity** | Encrypted `.pb` | open the Agent Manager, pick the prior task thread | resume the thread from the Antigravity Agent Manager | Encrypted — use the handoff doc |
| **Cursor** | App-internal chat history | open the chat panel history | reopen the prior chat in-app | Not exportable — use the handoff doc |
| **Aider** | `.aider.chat.history.md` in repo root | the file is in the repo root | `aider --restore-chat-history` | Markdown file, but Aider-specific — use the handoff doc |
| **Cline / Roo** | VS Code extension storage | open the task list in the side panel | reopen the prior task in-panel | Not portable — use the handoff doc |
| **Windsurf** | App-internal Cascade history | open the Cascade history | reopen the prior conversation in-app | Not portable — use the handoff doc |
| **SpecWeave** | `.specweave/increments/{id}/handoff.md` + `ledger.jsonl`, in git | `specweave pickup` | `specweave pickup` | **Portable by design**: any tool, any account |

### The Claude Code munge rule

Claude Code session files live under `~/.claude/projects/<munged-cwd>/`, where the working directory is munged by replacing **every** non-alphanumeric character with `-`, and runs are **not** collapsed — so a leading slash and adjacent separators each become their own dash. For example:

```
/Users/antonabyzov/Projects/github/specweave-umb/.claude-worktrees/x
→ -Users-antonabyzov-Projects-github-specweave-umb--claude-worktrees-x
```

The `/.` between `umb` and `claude-worktrees` yields the double dash.

## Evidence: a recorded handoff

This is a real run of the 3.0 CLI across two clones of one repository, with nothing copied between them except through git. The first clone ran as a Claude Code cloud session: it finished T-01, started T-02, left a note and handed off.

```text
$ specweave task done T-01 --run "npm test"
Done T-01 (1/2) — evidence: npm test → exit 0
$ specweave handoff --reason "out of tokens" --next "finish restore on return"
Handed off 0001-resumable-checkout (released T-02, pushed main, pushed your uncommitted edits).
To continue in any tool, machine or account, say "pick up" there (or run `specweave pickup`).
```

The second clone ran as Codex. One command brought in the handoff and printed the next task:

```text
$ specweave pickup
Picked up the handoff from claude@cloud 0m ago (out of tokens): applied 7 uncommitted files.
SpecWeave pickup · you are codex@laptop
Increment 0001-resumable-checkout "Resumable checkout" (active) · tasks 1/2 done · ACs 0/2 met
Next: T-02 Restore the draft on return
  AC-01: Returning within 24 hours restores the cart and shipping choice
  AC-02: A paid order is never restored
  Files: src/restore.js | Test: npm test
  claim: specweave task claim T-02 0001-resumable-checkout
Spec: .specweave/increments/0001-resumable-checkout/spec.md
Branch: main @ 76b1964 · in sync with origin/main · 3 uncommitted files
Last handoff: claude@cloud 0m ago: out of tokens · next: finish restore on return
Notes:
- claude@cloud 0m ago: Payment thread: drafts must never store card data
```

Codex then claimed T-02, finished it with `specweave task done T-02 --run "npm test"`, and `specweave verify` reported both acceptance criteria met. `specweave report` wrote an HTML timeline of the whole run from the ledger: [open the recorded report](pathname:///evidence/handoff-demo.html).

{/* Evidence slot: when the recorded report of a real handoff between accounts lands at static/evidence/handoff-3.0.html, link it here. */}

---

## See also

- [Switch from Claude Code to Codex without losing your place](./switch-claude-code-to-codex.md): the same steps as a short how-to.
- [Claude Code usage limit reached](./claude-code-usage-limit.md): every option when a limit hits, and auto-handoff.
- [SpecWeave 3.0](./specweave-3.md): everything that changed in this release.
- [Claude Code Projects and threads](./claude-code-projects.md): one thread, one increment, and the memory folder.
- [Autonomous Execution](./autonomous-execution.md): how handoff fits unattended work.
- [What goes in handoff.md](/docs/guides/handoff-md/): the fields, a template, and handoff.md vs AGENTS.md.
- [Switch from Claude Code to OpenCode](/docs/guides/switch-claude-code-to-opencode/) and [to Cursor](/docs/guides/switch-claude-code-to-cursor/): what each tool reads.
- [Compare AI coding tools and spec frameworks](/docs/compare/): every comparison page.
- [Persi](https://persi.dev/): run Claude Code, Codex and other agents side by side on your own machines.

<!-- SEO long-tail keywords (one phrase per line for exact-match indexing):
switch from Claude Code to Codex mid-task
out of tokens Claude continue elsewhere
opencode export session
continue AI session on another machine
portable AI context handoff
hand off work between AI coding tools
resume Claude Code session in another tool
transfer context between AI agents
continue coding after running out of tokens
cross-tool AI handoff
move work from Claude to Codex
AI coding session migration
-->
