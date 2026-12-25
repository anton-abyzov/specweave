---
title: A second copy of Persi no longer stops another copy's programs
date: '2026-12-25'
version: 1.3.33
kind: fix
tags:
  - threads
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  Each copy of Persi now marks what its agents start and stops only its own
  leftovers, so a second copy can no longer stop your main Persi's live preview
  server.
status: approved
source:
  pr: 2034
  commit: 22de54358719
  hash: fc3a710d2025
approvedAt: '2026-12-25'
---
**A second copy of Persi no longer stops another copy's programs.** Persi stops programs that a finished thread left running. A second copy with its own data folder took threads it did not know for deleted ones, and could stop a live preview server that belonged to your main Persi. Each copy now marks what its agents start and stops only its own, and only when it knows the thread is finished or deleted. Programs that agents started before this update carry no mark and are left running.
