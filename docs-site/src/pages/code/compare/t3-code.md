---
title: "SpecWithCode vs T3 Code"
description: "SpecWithCode 1.1.28 and T3 Code 0.1.13 compared: agents, delegation, usage limits, other machines, phone, platforms and license."
---

<head>
  <title>SpecWithCode vs T3 Code</title>
  <meta property="og:title" content="SpecWithCode vs T3 Code" />
  <meta name="twitter:title" content="SpecWithCode vs T3 Code" />
  <meta property="og:site_name" content="SpecWithCode" />
  <meta property="og:image" content="https://spec-weave.com/img/studio/og-specwithcode.jpg?v=icon-20261115" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:image" content="https://spec-weave.com/img/studio/og-specwithcode.jpg?v=icon-20261115" />
</head>

# SpecWithCode vs T3 Code

**SpecWithCode: the app that finishes the job.**

**Last verified: December 4, 2026.** This page compares SpecWithCode 1.1.28 with T3 Code 0.1.13, its latest stable release (T3 Code also ships nightly builds, noted where they differ). Every statement about T3 Code links to its own README, docs or source at the `v0.1.13` tag, re-read on that date. Both products change quickly, so follow the links for the current state. SpecWithCode is our product, so read this page with that in mind.

## In short

T3 Code and SpecWithCode are both free, MIT-licensed desktop apps that drive the coding agents you already have installed and signed in, on your own machines, with phone apps as remote controls. T3 Code's [README](https://github.com/pingdotgg/t3code/blob/v0.1.13/README.md) calls it "The open-source control plane for coding agents". It had 89,133 GitHub stars on December 4, 2026 ([repo](https://github.com/pingdotgg/t3code)), and has a hosted web client ([README](https://github.com/pingdotgg/t3code/blob/v0.1.13/README.md)), Intel Mac builds ([install](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/install.md)) and a long list of source-control integrations ([source control](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/source-control.md)). SpecWithCode puts a standing coordinator in each project, can continue a limited thread on another signed-in provider when the project's rule allows it, and keeps plans and evidence as files in git. Pick T3 Code for breadth of git tooling and community; pick SpecWithCode if you want a running thread to be able to continue on another signed-in provider when a plan runs out, when the project's limit rule allows it and that provider has room, with the plan and its record in your repository.

## At a glance

| | SpecWithCode 1.1.28 | T3 Code 0.1.13 |
|---|---|---|
| **What runs the agent** | Each vendor's own harness. Built in: Codex, Claude Code, Cursor, Grok, Muse Code (preview), OpenCode, Antigravity, Pi, plus any agent from the ACP Registry, such as GitHub Copilot or Gemini CLI ([harnesses](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/providers/harnesses.md)) | The agents' own harnesses: Claude Code, Codex, Cursor, OpenCode, Grok Build, Antigravity, Kiro, Pi, Muse Code, fx and any ACP agent ([README](https://github.com/pingdotgg/t3code/blob/v0.1.13/README.md), [FAQ](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/faq.md)) |
| **Providers** | The plans you already pay for, through each agent's own sign-in. | Your own subscriptions; "T3 Code does not resell tokens" ([README](https://github.com/pingdotgg/t3code/blob/v0.1.13/README.md)). API keys and OpenRouter as extra provider instances. Local models: "No" ([FAQ](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/faq.md)) |
| **Where code runs** | Your own computers | Wherever the T3 Code server runs, your machine or a VPS; desktop, web and phone are clients ([user guide](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/README.md)) |
| **Coordinator** | A standing coordinator per project that opens worker threads beside it on any provider or model ([project orchestration](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/project-orchestration.md)) | Any thread can delegate to child agents on another provider or model, in an isolated worktree or on a linked machine ([subagents](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/subagents.md)); durable Workflows under Labs ([workflows](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/workflows.md)). We found no standing per-project coordinator thread in its docs |
| **Usage limits** | A rule per project: Switch automatically (default), Offer the fallback, or Wait for the reset. Switching needs another provider signed in that is not full, or a chosen fallback model. A limit that resets within the project's wait window (30 minutes by default) is waited out on the same provider ([usage](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/usage.md)) | A fallback model "used for new threads when the default model's provider is out of usage" ([settings source](https://github.com/pingdotgg/t3code/blob/v0.1.13/apps/web/src/components/settings/ProjectDefaultsSettings.tsx)). A limited thread offers Resume, Resume at reset or Snooze until reset ([thread sidebar](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/thread-sidebar.md)). You can change a thread's model by hand |
| **Other machines** | A thread can move to another machine you own by a checked handoff of the conversation ([portable handoffs](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/portable-handoffs.md)) | T3 Connect, LAN, Tailscale or desktop-managed SSH; linked environments (beta) let agents work on another machine ([remote access](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/remote-access.md)). Moving a thread to another machine is merged for nightlies ([#44774](https://github.com/pingdotgg/t3code/pull/44774), [#44775](https://github.com/pingdotgg/t3code/pull/44775)), not in 0.1.13 |
| **Phone** | iPhone and iPad app on the App Store; Android app on Google Play (version 0.2.2 from November 5, 2026, behind the iPhone app). Push needs a Connect account ([notifications](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/mobile-notifications.md)) | iOS and Android apps as a remote control ([FAQ](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/faq.md)); push needs T3 Connect on phone and host ([notifications](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/mobile-notifications.md)) |
| **Platforms and signing** | macOS 13+ on Apple silicon, signed and notarized, no Intel build; Windows 10 and 11 (x64, arm64), Authenticode-signed; Linux x64 and arm64 AppImage and `.deb` with detached GPG signatures. No hosted web app ([install](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/install.md)) | macOS, Windows (also WSL) and Linux, Intel Macs through the desktop app ([install](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/install.md)); web at app.t3.codes ([README](https://github.com/pingdotgg/t3code/blob/v0.1.13/README.md)). Release workflow uses Apple notarization and Azure Trusted Signing ([workflow](https://github.com/pingdotgg/t3code/blob/v0.1.13/.github/workflows/release-desktop.yml)) |
| **License and price** | MIT ([LICENSE](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/LICENSE)); free, no account needed for the app. | MIT ([LICENSE](https://github.com/pingdotgg/t3code/blob/v0.1.13/LICENSE)); "Nothing. You pay your own model/agent providers." T3 Connect free for 3 host machines ([FAQ](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/faq.md)) |
| **Community** | 29 GitHub stars and 5 forks on December 4, 2026 ([repo](https://github.com/anton-abyzov/specwithcode)) | 89,133 GitHub stars and 15,410 forks on December 4, 2026 ([repo](https://github.com/pingdotgg/t3code)) |

## Where T3 Code is the better pick

- **Community and pace.** T3 Code had 89,133 GitHub stars to our 29 on December 4, 2026 and a public Discord linked from its [README](https://github.com/pingdotgg/t3code/blob/v0.1.13/README.md). More users means more issues found and answered in public.
- **Intel Macs and the browser.** It runs on Intel Macs through the desktop app ([install](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/install.md)) and has a hosted web client at app.t3.codes ([README](https://github.com/pingdotgg/t3code/blob/v0.1.13/README.md)). SpecWithCode has no Intel build and no hosted web app.
- **Source control breadth.** Its docs list GitHub, GitLab, Forgejo, Gitea, Bitbucket, Azure DevOps, GitCafe, Cursor Origin and Linear for pull requests, issues and CI ([source control](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/source-control.md)).
- **Sharing a thread.** Guest links (Labs) share one live thread with a teammate in their browser, and guest messages wait for your approval ([guest links](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/guest-links.md)). SpecWithCode has no shared multi-user workspace.
- **Load balancing new threads.** With two or more connected machines, it can pick a host for each new thread by preference ([remote access](https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/remote-access.md)).

## Where SpecWithCode is the better pick

- **A coordinator that stays with the project.** Each project keeps one coordinator thread; you ask it, and it opens workers on whichever provider or model fits ([project orchestration](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/project-orchestration.md)).
- **A running thread keeps going at a limit, if you allow it.** Under the project's Switch automatically rule, a limited turn continues on the fallback model or on another signed-in provider that is not full, unless the limit resets within the project's wait window (30 minutes by default). The new provider gets a budgeted slice of the history, not the old provider's reasoning ([usage](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/usage.md), [portable handoffs](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/portable-handoffs.md)). That is how you get more out of the plans you already pay for. T3 Code 0.1.13 describes its fallback model as used for new threads ([settings source](https://github.com/pingdotgg/t3code/blob/v0.1.13/apps/web/src/components/settings/ProjectDefaultsSettings.tsx)).
- **Plans and evidence in git.** With SpecWeave set up in a project (one press), each plan is a `spec.md` and task ledger in the repository ([plans and board](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/plans-and-board.md)). Another tool, account or machine can pick the work up from the files.
- **Review by another model family.** By hand from the thread menu, or automatically when a plan finishes (off by default), and a reviewer from the author's model family is refused when the app can tell which family wrote the work ([adversarial review](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/adversarial-review.md)).
- **Your own Chrome and your Mac.** The [SpecWithCode Browser](https://chromewebstore.google.com/detail/okoinngelinfjfkmkcnbgndapeiofgbb) extension lets agents work in paired profiles of your signed-in Chrome, and computer use drives Mac apps (macOS only) ([computer use](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/computer-use.md)).
- **Moving a thread between your machines.** In the released app a thread moves to another machine you own by a checked handoff ([portable handoffs](https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/portable-handoffs.md)).

Gaps to weigh on our side: Cursor and Antigravity have no recorded project run yet, Muse Code is a preview, the Android app lags the iPhone app, and Linux builds carry GPG signatures only.

## Measured

We ran both apps side by side on December 4, 2026: SpecWithCode 1.1.28 and T3 Code 0.1.13, as isolated copies of the released builds on an Apple M5 Max, alternating which went first. The interface tests use headless Chromium, so they measure main-thread work and click-to-paint time, not frames on a real display. Times are medians. The [harness, raw samples and every result](https://github.com/anton-abyzov/specwithcode/tree/main/docs/benchmarks/2026-12-04-t3-code), including the tests T3 Code won, are public so you can repeat them.

| Test | SpecWithCode 1.1.28 | T3 Code 0.1.13 |
|---|---|---|
| Open a project with 500 threads in the web client (10 runs) | 1,049 ms | 1,759 ms |
| Switch between threads in that project (20 switches) | 131 ms | 262 ms |
| App size on disk | 439 MiB | 571 MiB |

The first two rows are tests where SpecWithCode was ahead in both of two runs that day. App size was measured once. T3 Code was ahead in other tests, and one came out level; the full results, wins and losses, are at the link above.

## Also in SpecWithCode

Editable sheets, whiteboards, forms, docs and designs are built in and kept on an Artifacts shelf. T3 Code has artifact features of its own; this page does not compare them.

## Try it

On an Apple silicon Mac:

```bash
curl -fsSL https://specwithcode.com/install.sh | bash
```

For Windows and Linux, use the [download page](/code/download/). The source is at [github.com/anton-abyzov/specwithcode](https://github.com/anton-abyzov/specwithcode).

## Sources

All read on December 4, 2026.

T3 Code (tag `v0.1.13`, commit `bc0f04da94f6`, released November 26, 2026):

- https://github.com/pingdotgg/t3code/releases/tag/v0.1.13
- https://github.com/pingdotgg/t3code/blob/v0.1.13/README.md
- https://github.com/pingdotgg/t3code/blob/v0.1.13/LICENSE
- https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/README.md
- https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/faq.md
- https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/subagents.md
- https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/workflows.md
- https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/thread-sidebar.md
- https://github.com/pingdotgg/t3code/blob/v0.1.13/apps/web/src/components/settings/ProjectDefaultsSettings.tsx
- https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/remote-access.md
- https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/mobile-notifications.md
- https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/install.md
- https://github.com/pingdotgg/t3code/blob/v0.1.13/.github/workflows/release-desktop.yml
- https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/source-control.md
- https://github.com/pingdotgg/t3code/blob/v0.1.13/docs/user/guest-links.md
- https://github.com/pingdotgg/t3code/pull/44774 and https://github.com/pingdotgg/t3code/pull/44775 (merged November 30, 2026)
- https://github.com/pingdotgg/t3code (star and fork counts)
- https://github.com/anton-abyzov/specwithcode/tree/main/docs/benchmarks/2026-12-04-t3-code (measurements, December 4, 2026)

SpecWithCode (tag `v1.1.28`, released December 4, 2026):

- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/providers/harnesses.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/project-orchestration.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/usage.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/portable-handoffs.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/mobile-notifications.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/install.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/plans-and-board.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/studio/adversarial-review.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/docs/user/computer-use.md
- https://github.com/anton-abyzov/specwithcode/blob/v1.1.28/LICENSE
- https://github.com/anton-abyzov/specwithcode (star and fork counts)
