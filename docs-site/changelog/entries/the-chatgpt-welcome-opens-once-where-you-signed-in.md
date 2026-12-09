---
title: 'The ChatGPT welcome opens once, where you signed in'
date: '2026-11-13'
version: 1.0.282
kind: fix
tags:
  - codex
platforms:
  - mac
  - windows
  - linux
summary: >-
  It no longer pops up on your other Macs or for an account that was already
  connected.
status: approved
source:
  pr: 325
  commit: 2ce05fec6bff
  hash: 6d68e2e92dca
approvedAt: '2026-12-09'
---
The **Your ChatGPT plan is connected** welcome now opens only on the computer where you signed in to ChatGPT, and only once per account. Before, it opened in any app window that could see a machine with a newly connected ChatGPT account, so signing in on one Mac popped it up on your other Macs too, and a fresh install showed it for an account that was already signed in. It now follows a sign-in started in that window (in first-run setup, Settings > Providers or Add ChatGPT account); a cancelled sign-in, or one that does not finish within an hour, does not open it. Accounts you already dismissed it for stay dismissed.
