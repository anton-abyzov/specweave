---
title: Long folder copies between machines report what failed
date: '2026-12-29'
version: 1.3.52
kind: improved
tags:
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  A finished folder copy keeps its result and the list of failed files, a lost
  connection is reported, and an agent can cancel a copy and remove its partial
  files.
status: approved
source:
  pr: 2217
  commit: 43bb3f01b09a
  hash: 9b72edc793f5
approvedAt: '2026-12-29'
---
**Long folder copies between machines report what failed.** When a copy took longer than its first answer and a file failed, asking for its result started the copy again, and the list of failed files never arrived. A finished copy now keeps its result and that list, and a lost connection is reported before the copy continues. An agent can also give a copy up: Persi stops it and removes only that copy's partial files from its destination folder.
