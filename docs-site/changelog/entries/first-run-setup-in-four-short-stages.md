---
title: First-run setup in four short stages
date: '2026-11-18'
version: 1.0.366
kind: improved
tags:
  - getting-started
platforms:
  - mac
  - windows
  - linux
summary: >-
  Sign in, Agents, Access and Projects, and only Agents asks for anything.
  Access is now a clear list of what agents can use.
status: approved
source:
  pr: null
  commit: b5629f6981be
  hash: 77a931877c5e
approvedAt: '2026-12-09'
---
First-run setup now has at most four stages, Sign in, Agents, Access and Projects, and only Agents asks for anything. The Access step, now titled **What agents can use**, is a list instead of one question: **Files and commands** (Full access or Supervised), **Your browser** (pair a Chrome profile), **Mac apps** (Screen Recording and Accessibility) and, last on a Mac, **Full Disk Access for agents (optional)**. Each row shows its live state and has its own button, and **Continue** and Enter change nothing, where before the filled button and Enter turned Full access on. Answering Full access no longer leaves the step. **Your browser** and **Mac apps** show only in the desktop app, for the computer it runs on; a browser tab gets only **Files and commands**. After **Quit & Reopen** for Screen Recording, setup opens again on Access for the same machines. Each step has its own small picture and soft motion, and nothing moves with reduced motion on. Everything you skip stays in Settings, on the thread cards and in the composer (see `docs/user/welcome-wizard.md`).
