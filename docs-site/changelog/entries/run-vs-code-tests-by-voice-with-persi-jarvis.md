---
title: Run VS Code tests by voice with Persi Jarvis
date: '2026-12-18'
version: 1.3.8
kind: new
tags:
  - voice
  - assistant
  - computer-use
platforms:
  - mac
summary: >-
  On Mac, ask Persi Jarvis to run one test, the tests in a file or all tests. It
  reports which tests passed or failed and explains failures.
status: approved
source:
  pr: 1818
  commit: 9d4fd8c2e78a
  hash: 690f2aad2d3d
approvedAt: '2026-12-19'
---
Save your changes first. Persi Jarvis won’t start a run while a file has unsaved changes.

With Visual Studio Code in front, say “run the test”, “run the tests in this file” or “run all tests”. Persi Jarvis opens the **Testing** view, uses VS Code’s own commands and waits for the results of that run. These commands run without a model.
