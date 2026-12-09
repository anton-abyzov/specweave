---
title: Managed Codex sign-ins stop failing on subagents
date: '2026-12-01'
version: 1.1.9
kind: fix
tags:
  - codex
  - models
platforms:
  - mac
  - windows
  - linux
summary: >-
  The "User subscription sharing" error is gone, and a thread stuck on it
  recovers on its next message.
status: approved
source:
  pr: 1106
  commit: 8ebcc6be71fe
  hash: c9d40c330c77
approvedAt: '2026-12-09'
---
Managed Codex sign-ins no longer fail with "User subscription sharing currently supports only text, image…". Codex's native subagents are off there, and work is delegated through SpecWithCode. A thread already stuck on that error recovers on its next message: Codex forgets the turns with subagent messages and gets a short recap of them.
