---
title: Pick a GitHub login for each repository
date: '2026-12-20'
version: 1.3.20
kind: new
tags:
  - settings
  - repositories
platforms:
  - mac
  - windows
  - linux
summary: >-
  Add an owner/repo or owner/* rule under a GitHub host in Source Control
  settings, and agents in matching checkouts run gh as the login you choose.
  Other repositories keep the host's default account.
status: approved
source:
  pr: 1940
  commit: 9f0203aef7f5
  hash: 2c3d2d70fe4a
approvedAt: '2026-12-21'
---
**Pick a GitHub login for each repository.** In **Settings > Projects > Source Control**, each GitHub host now has a **Repository accounts** box. Enter `owner/repo` for one repository or `owner/*` for every repository of an owner, then choose one of your gh logins. Agents working in a matching checkout, in any of its worktrees, run `gh` as that login, and the host's default account still covers every other repository. If Persi cannot confirm that gh is signed in as the chosen login, the turn does not start instead of running under another account. The rules do not apply on GitHub Enterprise Server, which keeps gh's own per-host sign-in. See [GitHub](https://github.com/anton-abyzov/persi/blob/main/docs/user/source-control.md#github).
