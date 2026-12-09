---
title: First-run setup keeps your Files and commands answer
date: '2026-11-18'
version: 1.0.366
kind: fix
tags:
  - getting-started
platforms:
  - mac
  - windows
  - linux
summary: >-
  A second Quit & Reopen during setup no longer loses the Files and commands row
  or its saved answer.
status: approved
source:
  pr: null
  commit: b5629f6981be
  hash: b9ebdd279700
approvedAt: '2026-12-09'
---
After a second **Quit & Reopen** from first-run setup while settings were still loading, the **Files and commands** row and its saved answer no longer go missing on the next reopen.
