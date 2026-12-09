---
title: Reply and view settings behind one header icon
date: '2026-12-07'
version: 1.1.59
kind: improved
tags:
  - threads
platforms:
  - mac
  - windows
  - linux
summary: >-
  Hover it to read both settings and what they do; click it for the same
  choices. The thread title gets its room back.
status: approved
source:
  pr: 1339
  commit: 468949c95303
  hash: f8b0374e3fa0
approvedAt: '2026-12-09'
---
The "Concise · Folded steps" button in a thread's header is now one icon, the same in worker threads, the coordinator and chats. Hover it to read both settings with their current values and what each does ("Agent replies in this project: Concise" and "Conversation shows: Folded steps"); click it for the same choices as before. Before, the two names sat side by side in the header with nothing saying what either meant, and took room from the thread's title.
