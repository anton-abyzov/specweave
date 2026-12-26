---
title: Project memory and usage
description: Understand shared memory, independent native conversations, cache reporting and the difference between token usage and billed spend in Persi.
---

import TutorialEmbed from '@site/src/components/TutorialVideo/TutorialEmbed';

# Project memory and usage

Share durable facts across your project. Keep each worker's conversation and provider cache with the provider that owns it.

:::info Early access
Persi is free for every developer and team ([what stays free](/pricing)) and in early access ([download for macOS, Windows or Linux](https://persi.dev/)); each machine that runs work needs the current version installed. See [Persi projects](./projects.md) for availability.
:::

| Kind of context | What belongs there |
| --- | --- |
| Project goal and instructions | The outcome, standing rules and constraints. |
| Project memory | Decisions, useful facts, pitfalls and links to evidence. |
| Project plan | Acceptance criteria, assignments, progress and verification results. |
| Native thread history | The worker's messages, tool calls and provider-managed compaction. |
| Provider cache | Temporary reuse of processed input, when the provider reports it. |

## Keep memory small and useful

Open **Project settings > Instructions** and go to **Project memory**. Add a Markdown file, edit its contents and save. Use `MEMORY.md` as a short index, with topic files such as `architecture.md` for details. Include the source and date for facts that can change. Store a link to a test receipt rather than pasting an entire log into every thread.

Every thread receives `CORE.md`, up to 4,500 characters. Keep the standing rules there. A project without one gives threads the start of `MEMORY.md`. Agents find the other files by search.

Files are scoped to this Persi project. Saving checks the revision you edited; a conflicting change is rejected so another writer's work is preserved. Read the current version and reconcile the changes before retrying. The same revision check protects deletion.

The current limits are 256 KiB per memory file, 16 MiB per project and 4,096 files. Memory names must be plain Markdown filenames, not directory paths. Context sent to a provider is bounded, so a large memory collection does not mean every file is loaded into every turn.

Memory records context, not permission or proof. A note saying “approved” does not answer a pending tool approval. A note saying “finished” does not verify a task.

## Native conversations and caching

Claude Code and Codex keep independent native session histories. Compaction summarizes a conversation to fit its context window; project memory preserves selected facts outside that conversation. Changing providers does not transfer opaque conversation state, native cache entries or account credentials. Carry a concise brief and evidence into a new thread when changing tools.

Reuse a relevant thread for related work, keep standing instructions concise and avoid copying large logs into every request. These practices reduce repeated context. Cache reuse still depends on the native provider, model and prompt. Persi does not promise cache hits or a percentage saving. Claude Code documents matching prefixes and invalidation in its [prompt caching guide](https://code.claude.com/docs/en/prompt-caching).

## Read the usage breakdown

Open the **More** menu in the project header and choose **Usage**. The page shows recorded tokens by model, the coordinator's share and clickable thread rows. A model change does not reattribute old turns to the thread's current model.

For all projects, open **Usage** from the account menu. It has **Cost**, **Tokens**, **Limits**, **Accounts**, **Machines** and **Delivered**.

**Input** includes cache reads and cache writes. Those columns describe subsets of input; adding them again would double-count usage. Output is separate. The cache read ratio is weighted by input tokens and shown only when the required reporting is complete.

**Not reported** means the provider or stored turn did not supply enough information. Incomplete-usage notices identify missing threads or turns; totals cover known data. Separate subagent usage is excluded from the displayed main-agent totals. An empty synthetic thread has no usage evidence, rather than proof that execution was free.

**Equivalent API cost** is an estimate based on available per-turn usage and pricing information. It is not your subscription bill, money paid or remaining plan allowance. Unknown estimates stay unknown. Check the provider's own billing and quota controls for those quantities.

Return to [Persi projects](./projects.md) or continue with [plans and routines](./plans-and-routines.md).

## Video walkthroughs

### Keep working when a provider runs out

<TutorialEmbed slug="provider-runs-out" />

### Shared facts, honest usage

<TutorialEmbed slug="memory-and-usage" />

Narrated walkthrough with English captions and synthetic project data. On a phone, use fullscreen or the guide page for the dense desktop interface.

Steps and full transcript: [Shared facts, honest usage](/tutorials/memory-and-usage/#transcript-title)
