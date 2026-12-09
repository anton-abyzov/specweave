---
title: "SpecWithCode vs Conductor"
description: "SpecWithCode 1.1.63 and Conductor 0.104 compared: agents, usage limits, cloud, phone, platforms and price, after Meta acquired Conductor."
---

<head>
  <title>SpecWithCode vs Conductor</title>
  <meta property="og:title" content="SpecWithCode vs Conductor" />
  <meta name="twitter:title" content="SpecWithCode vs Conductor" />
  <meta property="og:site_name" content="SpecWithCode" />
  <meta property="og:image" content="https://spec-weave.com/img/studio/og-specwithcode.jpg?v=icon-20261115" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:image" content="https://spec-weave.com/img/studio/og-specwithcode.jpg?v=icon-20261115" />
</head>

# SpecWithCode vs Conductor

**SpecWithCode: the app that finishes the job.**

**Last verified: December 9, 2026.** This page compares SpecWithCode 1.1.63 with Conductor 0.104, released December 4, 2026 ([changelog](https://www.conductor.build/changelog/0.104.0-free-muse-ember-1-1-through-conductor)). Every statement about Conductor links to its own site, docs or changelog, or to the news report of its acquisition, read on that date. Both products change quickly, so follow the links for the current state. SpecWithCode is our product, so read this page with that in mind.

## What changed in November

Meta acquired Conductor on November 4, 2026 ([TechCrunch](https://techcrunch.com/2026/11/04/meta-acquires-ai-coding-startup-conductor/), [Conductor's announcement](https://www.conductor.build/announcement)). The same day, Conductor's changelog said Conductor Cloud would go read-only on November 13 and shut down on November 20, and that the local app would get fixes until early 2027 ([0.93.0](https://www.conductor.build/changelog/0.93.0-conductor-is-joining-meta)). On November 13 that notice was withdrawn: "Conductor isn't shutting down. It's back, and we're building again." ([0.94.2](https://www.conductor.build/changelog/0.94.2-conductor-is-back)). Releases have continued since, up to 0.104 on December 4 ([0.104.0](https://www.conductor.build/changelog/0.104.0-free-muse-ember-1-1-through-conductor)). If you are weighing whether to stay, the rest of this page compares what each app does today.

## In short

Conductor is a Mac app that runs Claude Code, Codex, Cursor, OpenCode, Muse Code and Antigravity in parallel ([docs](https://www.conductor.build/docs)), each task in its own git worktree with its own files, branch, chats and review flow ([git worktrees](https://www.conductor.build/docs/concepts/git-worktrees)). It is free to use and does not bill or resell model usage ([harnesses](https://www.conductor.build/docs/reference/harnesses)). SpecWithCode is a desktop app for macOS, Windows and Linux over the agents' own harnesses, with a standing coordinator per project and plans kept as files in git. Pick Conductor for a polished review-and-merge loop on one Mac and hosted cloud workspaces; pick SpecWithCode if you want one coordinator per project, Windows or Linux, and a thread that continues on another provider at a limit as a new turn with recent history, not the first agent's reasoning or tool state, when that provider is signed in and has room and the project's limit rule is Switch automatically (under Offer you press Continue; under Wait for the reset nothing moves).

## At a glance

| | SpecWithCode 1.1.63 | Conductor 0.104 |
|---|---|---|
| **What runs the agent** | Each vendor's own harness: Codex, Claude Code, Grok Build (CLI and Cursor account), OpenCode and Pi ([harnesses](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/providers/harnesses.md)), Muse Code as a preview ([Muse Code](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/studio/muse-code.md)), and agents from the ACP Registry such as GitHub Copilot, Gemini CLI and Antigravity ([ACP agents](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/providers-acp.md), [Antigravity](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/providers-antigravity.md)) | Claude Code, Codex, Cursor, OpenCode, Muse Code and Antigravity ([docs](https://www.conductor.build/docs)). Muse Ember 1.1 is free in local workspaces without your own Meta subscription or API key ([0.104.0](https://www.conductor.build/changelog/0.104.0-free-muse-ember-1-1-through-conductor)) |
| **Providers** | The plans you already pay for, through each agent's own sign-in. | Usage is billed through your provider account or API key ([harnesses](https://www.conductor.build/docs/reference/harnesses)); by default it uses the auth tokens already on your machine ([FAQ](https://www.conductor.build/docs/faq)) |
| **Where code runs** | Your own computers, or Linux machines it creates in your own Hetzner Cloud account, paid to Hetzner directly ([cloud environments](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/cloud-environments.md)). Work stops when the machine sleeps ([README](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/README.md)) | Local workspaces on your Mac. Conductor Cloud workspaces run in isolated sandboxes, so agents keep working when you close the app; Cloud starts with a Pro sign-up ([0.78.0](https://www.conductor.build/changelog/0.78.0-introducing-conductor-cloud)) |
| **Coordinator** | A standing coordinator per project that opens worker threads beside it on any provider or model ([project orchestration](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/studio/project-orchestration.md)) | Parallel workspaces, each with its own chats ([git worktrees](https://www.conductor.build/docs/concepts/git-worktrees)) |
| **Usage limits** | A rule per project: Switch automatically (default), Offer the fallback, or Wait for the reset. Under Switch automatically, a limited turn continues on another provider as a new turn with recent history, not the first agent's reasoning or tool state, when that provider is signed in and has room (under Offer you press Continue; under Wait for the reset nothing moves). A limit that resets within the project's wait window (30 minutes by default) is waited out on the same provider ([usage](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/usage.md)) | When Claude Code or Codex stops on a usage limit, Conductor can resume the chat once the limit resets ([0.99.0](https://www.conductor.build/changelog/0.99.0-auto-resume-for-claude-code-and-codex)). You can switch a chat to another agent's model and keep the conversation ([0.104.0 notes, "New in 0.104.1"](https://www.conductor.build/changelog/0.104.0-free-muse-ember-1-1-through-conductor)) |
| **Phone** | iPhone and iPad app on the App Store and an Android app on Google Play ([README](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/README.md)). Push needs a Connect account ([notifications](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/mobile-notifications.md)) | iOS app: chat with agents and merge pull requests from your phone; works with cloud workspaces ([0.90.0](https://www.conductor.build/changelog/0.90.0-conductor-for-ios)). A paired phone gets remote control of the Mac app, which can keep the Mac awake ([0.104.0](https://www.conductor.build/changelog/0.104.0-free-muse-ember-1-1-through-conductor)) |
| **Platforms** | macOS 13+ on Apple silicon, no Intel build; Windows 10 and 11 (x64, arm64); Linux x64 and arm64 ([install](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/install.md)) | macOS; "not available for Windows or Linux yet" ([install](https://www.conductor.build/docs/installation)) |
| **Accounts and price** | MIT ([LICENSE](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/LICENSE)); free, no account needed for the app. | "Conductor is free to use" ([harnesses](https://www.conductor.build/docs/reference/harnesses)); needs GitHub and at least one agent provider ([install](https://www.conductor.build/docs/installation)). Free, Pro and Team plans appear in the app ([0.78.0](https://www.conductor.build/changelog/0.78.0-introducing-conductor-cloud)) |
| **Plans and setup** | With SpecWeave set up in a project, each plan is a spec with tasks in your repository ([plans and board](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/plans-and-board.md)) | Setup scripts and actions are saved in each person's Conductor, not in the repository ([scripts](https://www.conductor.build/docs/reference/scripts)) |

## Where Conductor is the better pick

- **Review and merge in one place.** The diff viewer takes comments on changed lines and sends them to the agent ([diff viewer](https://www.conductor.build/docs/reference/diff-viewer)), and the Checks tab gathers git status, CI, deployments, comments and todos before you merge ([first workspace](https://www.conductor.build/docs/first-workspace), [checks](https://www.conductor.build/docs/reference/checks)). SpecWithCode has no line comments on diffs.
- **Starting from an issue.** A workspace can start from a branch, pull request, GitHub issue or Linear issue ([first workspace](https://www.conductor.build/docs/first-workspace)). SpecWithCode has no issue list and no Linear integration.
- **Hosted cloud workspaces.** Conductor Cloud keeps agents working when you close the app, on its own sandboxes ([0.78.0](https://www.conductor.build/changelog/0.78.0-introducing-conductor-cloud)). SpecWithCode is not a cloud service: work runs on a machine you own or rent, and stops when it sleeps ([README](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/README.md)).
- **A free model in the box.** Muse Ember 1.1 runs free in local workspaces without your own Meta subscription or API key ([0.104.0](https://www.conductor.build/changelog/0.104.0-free-muse-ember-1-1-through-conductor)). SpecWithCode runs only on the plans and keys you bring.
- **Switching a chat by hand.** Conductor lets you move a chat to another agent's model and keeps the conversation, with the new agent caught up ([0.104.0 notes, "New in 0.104.1"](https://www.conductor.build/changelog/0.104.0-free-muse-ember-1-1-through-conductor)).

## Where SpecWithCode is the better pick

- **Windows and Linux.** SpecWithCode ships for macOS, Windows and Linux ([install](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/install.md)). Conductor is not available for Windows or Linux yet ([install](https://www.conductor.build/docs/installation)).
- **Continuing on another provider at a limit, without you.** A limited turn continues on another provider by itself, as a new turn with a budgeted slice of recent history and not the first agent's reasoning or tool state, only when that provider is signed in and has room and the project's limit rule is Switch automatically (under Offer you press Continue; under Wait for the reset nothing moves), and not when the limit resets within the project's wait window ([usage](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/usage.md), [portable handoffs](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/portable-handoffs.md)). Conductor's auto-resume waits for the same provider's reset ([0.99.0](https://www.conductor.build/changelog/0.99.0-auto-resume-for-claude-code-and-codex)), and its switch to another agent is a choice you make in the chat ([0.104.0 notes](https://www.conductor.build/changelog/0.104.0-free-muse-ember-1-1-through-conductor)).
- **A coordinator that belongs to the project.** Each project keeps one coordinator thread that opens workers on any provider or model ([project orchestration](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/studio/project-orchestration.md)).
- **Plans and evidence in git.** With SpecWeave set up in a project (one press), each plan is a spec with tasks in the repository ([plans and board](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/plans-and-board.md)). Conductor keeps scripts and actions in each person's app, not in the repository ([scripts](https://www.conductor.build/docs/reference/scripts)).
- **Review by another model family.** By hand from the thread menu, or automatically when a plan finishes (off by default); reviewers from the model family that did the work are skipped ([adversarial review](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/studio/adversarial-review.md)).
- **Moving a thread between your machines.** A thread moves to another machine you own by a checked handoff of the conversation ([portable handoffs](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/portable-handoffs.md)).

Gaps to weigh on our side: no Intel Mac build, no issue list, and Grok Build (Cursor account) and Antigravity workers have no recorded project run yet ([README](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/README.md)). Our community is small: 30 GitHub stars on December 9, 2026 ([repo](https://github.com/anton-abyzov/specwithcode)).

## Not compared

We found no price list, open-source license or public source repository for Conductor on the pages we read, so this page states none. Its customer terms are at [conductor.build/terms](https://www.conductor.build/terms).

## Try it

On an Apple silicon Mac:

```bash
curl -fsSL https://specwithcode.com/install.sh | bash
```

For Windows and Linux, use the [download page](/code/download/). The source is at [github.com/anton-abyzov/specwithcode](https://github.com/anton-abyzov/specwithcode).

## Sources

All read on December 9, 2026.

Conductor (0.104, released December 4, 2026):

- https://techcrunch.com/2026/11/04/meta-acquires-ai-coding-startup-conductor/
- https://www.conductor.build/announcement
- https://www.conductor.build/changelog/0.93.0-conductor-is-joining-meta
- https://www.conductor.build/changelog/0.94.2-conductor-is-back
- https://www.conductor.build/changelog/0.104.0-free-muse-ember-1-1-through-conductor
- https://www.conductor.build/changelog/0.99.0-auto-resume-for-claude-code-and-codex
- https://www.conductor.build/changelog/0.90.0-conductor-for-ios
- https://www.conductor.build/changelog/0.78.0-introducing-conductor-cloud
- https://www.conductor.build/docs
- https://www.conductor.build/docs/installation
- https://www.conductor.build/docs/faq
- https://www.conductor.build/docs/first-workspace
- https://www.conductor.build/docs/concepts/git-worktrees
- https://www.conductor.build/docs/reference/harnesses
- https://www.conductor.build/docs/reference/scripts
- https://www.conductor.build/docs/reference/diff-viewer
- https://www.conductor.build/docs/reference/checks
- https://www.conductor.build/terms

SpecWithCode (tag `v1.1.63`, released December 8, 2026):

- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/README.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/providers/harnesses.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/studio/project-orchestration.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/usage.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/portable-handoffs.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/cloud-environments.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/studio/muse-code.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/providers-acp.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/providers-antigravity.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/mobile-notifications.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/install.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/plans-and-board.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/studio/adversarial-review.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/LICENSE
- https://github.com/anton-abyzov/specwithcode (star count)
