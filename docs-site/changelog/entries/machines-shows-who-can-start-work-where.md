---
title: Machines shows who can start work where
date: '2026-12-29'
version: 1.3.51
kind: improved
tags:
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  Agent access lists each direction separately, Allow checks that access really
  started, and pending changes show progress and block repeat clicks.
status: approved
source:
  pr: 2190
  commit: c506c1f0d0ef
  hash: 3097bedba73b
approvedAt: '2026-12-29'
---
**Machines shows who can start work where.** Connect app opens a machine's projects. Agent access lists each direction separately and marks the other direction as optional. Allow now checks whether access actually started, including when an older machine reports an expired session as renewable. Pending changes show progress and block repeat clicks.
