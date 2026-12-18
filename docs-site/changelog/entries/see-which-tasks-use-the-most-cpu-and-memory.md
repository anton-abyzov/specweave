---
title: See which tasks use the most CPU and memory
date: '2026-12-17'
version: 1.3.2
kind: new
tags:
  - machines
  - threads
  - usage
platforms:
  - mac
  - windows
  - linux
summary: >-
  Hover over the meter beside Artifacts to see the top 5 consumers of CPU and
  memory. Open Machine resources to inspect a task or jump to its thread.
status: approved
source:
  pr: 1742
  commit: a21c43d0d325
  hash: 7c871c83d1ea
approvedAt: '2026-12-18'
---
In **Overview > Machine resources**, sort by CPU cores or memory. Expand a task to see its processes and open the thread behind it.

Persi asks before closing a preview, stopping a thread or closing a terminal. Other apps and system processes are read-only.
