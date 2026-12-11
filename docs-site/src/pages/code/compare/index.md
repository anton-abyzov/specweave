---
title: "Persi compared: the app that finishes the job"
description: "Persi beside T3 Code, Orca, bb, Claude Code desktop, the Codex app and Conductor. Dated, sourced, with where each one is the better pick."
---

<head>
  <title>Persi compared: the app that finishes the job</title>
  <meta property="og:title" content="Persi compared: the app that finishes the job" />
  <meta name="twitter:title" content="Persi compared: the app that finishes the job" />
  <meta property="og:site_name" content="Persi" />
  <meta property="og:image" content="https://spec-weave.com/img/studio/og-persi.jpg?v=persi-20261211" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:image" content="https://spec-weave.com/img/studio/og-persi.jpg?v=persi-20261211" />
</head>

# Persi: the app that finishes the job

**Last verified: December 4, 2026, and December 9, 2026 for Conductor.** Several good apps put your coding agents in one window. Persi is built for the part after that: getting the work finished when you are not watching. Each page below compares Persi with one other product (1.1.28 on the first five pages, 1.1.63 on the Conductor page), links every statement about that product to its own docs or source, and says where it is the better pick. Persi is our product, so read these pages with that in mind.

## Compare

- [Persi vs T3 Code](https://persi.dev/compare/t3-code/)
- [Persi vs Orca](https://persi.dev/compare/orca/)
- [Persi vs bb](https://persi.dev/compare/bb/)
- [Persi vs Claude Code desktop](https://persi.dev/compare/claude-code-desktop/)
- [Persi vs the Codex app](https://persi.dev/compare/codex-app/)
- [Persi vs Conductor](/code/compare/conductor/)

## What "finishes the job" means

| When | What Persi does | What it needs |
|---|---|---|
| A plan hits its limit in the middle of a task | The thread can continue on another provider by itself, as a new turn with a budgeted slice of the history, not the old provider's reasoning or tool state | The project rule is Switch automatically (the default), another provider is signed in with room left, and the limit does not reset within the project's wait window (30 minutes by default; inside it the thread waits and resumes on the same provider) |
| A project has many tasks | A standing coordinator in the project hands work to worker threads on Claude Code, Codex, GitHub Copilot and other agents | Those providers are signed in |
| The work is done | A review by a different model family can start by itself, and a reviewer from the author's family is refused when the app can tell which family wrote the work | You turn it on; it is off by default |
| You need to know what was planned and what was proven | The spec, acceptance criteria and task record are files in your repository | The project uses SpecWeave (one press to set up) and you commit the files |

Sheets, whiteboards, forms, docs and designs are built in and kept on an Artifacts shelf.

## Where the others are ahead

Community size: Persi had 29 GitHub stars on December 4, 2026, and each page gives the other product's count on that date with its source. Conductor has no public repository we could find, so its page gives no count. Persi also has no Intel Mac build, no hosted web app and no issue list. Version 1.1.28 had no thread or worktree commands in its CLI; 1.1.63 has them ([command line](https://github.com/anton-abyzov/specwithcode/blob/v1.1.63/docs/user/command-line.md)). Each page names what its product does better, with sources.

## Try it

On an Apple silicon Mac:

```bash
curl -fsSL https://specwithcode.com/install.sh | bash
```

For Windows and Linux, use the [download page](https://persi.dev/download/). The source is at [github.com/anton-abyzov/specwithcode](https://github.com/anton-abyzov/specwithcode).
