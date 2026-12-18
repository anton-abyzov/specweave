---
title: Resolve a failed thread without losing queued messages
date: '2026-12-18'
version: 1.3.6
kind: fix
tags:
  - threads
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  Resolve keeps held messages in order without starting a model. The queue stays
  paused when you reopen the thread.
status: approved
source:
  pr: 1791
  commit: 43e7892dceb5
  hash: 2ec017c19823
approvedAt: '2026-12-18'
---
If work is still running or the other machine refuses the change, look beside **Resolve** for the reason.
