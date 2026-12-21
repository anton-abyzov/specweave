---
title: Threads with a removed folder come back after a project folder change
date: '2026-12-20'
version: 1.3.20
kind: fix
tags:
  - threads
  - git
platforms:
  - mac
  - windows
  - linux
summary: >-
  When a thread's folder is gone, Persi looks for its branch in the repository
  the folder came from and in the project's former folders, then recreates the
  folder from it.
status: approved
source:
  pr: 1940
  commit: 9f0203aef7f5
  hash: 0fe317c66a99
approvedAt: '2026-12-21'
---
**Threads with a removed folder come back after a project folder change.** When a thread's own folder is gone, Persi now also looks for its branch in the repository the folder was made from and in the project's former folders. If no repository has the branch and the thread never ran, Persi makes the folder again on a new branch with the same name and starts the turn. Otherwise the message names the repositories Persi checked and gives a `git -C <repository> branch <branch> <commit>` command to bring the branch back. The banner action that recreates the folder searches the same places.
