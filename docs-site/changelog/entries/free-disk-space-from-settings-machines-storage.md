---
title: Free disk space from Settings > Machines > Storage
date: '2026-12-11'
version: 1.1.74
kind: new
tags:
  - storage
  - machines
  - settings
platforms:
  - mac
  - windows
  - linux
summary: >-
  When the app folder is over its warning size, Reclaim space lists finished
  worktrees, idle dependency installs, old database copies and scratch folders,
  with a Remove button for what is safe.
status: approved
source:
  pr: 1529
  commit: 952c33ef8a62
  hash: 014cedc2c7c6
approvedAt: '2026-12-11'
---
**Settings > Machines > Storage has a Reclaim space section** when a machine's app folder is over its warning size. It lists finished worktrees, dependency installs in idle worktrees, database copies made before updates and scratch folders, each with what it holds and what is safe to remove now, and a **Remove** button with the size for each one that has something safe. The machine checks again when you press it and removes only what is still safe. Scratch folders that hold media, large files or unsaved Git work, or that could not be checked, are listed with the reason and removed only one at a time after you confirm. When the cleanup of old database copies stopped, the reason shows under its row. The "Over the warning size" status and the low disk space notice's **Review storage** open this section. Translated in every app language.
