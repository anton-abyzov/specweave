---
title: Answered questions close their cards
date: '2026-11-14'
version: 1.0.295
kind: fix
tags:
  - threads
  - assistant
platforms:
  - mac
  - windows
  - linux
summary: >-
  When a coordinator answers a worker's question for you, the card closes and
  the thread leaves Needs you.
status: approved
source:
  pr: 379
  commit: d75af7fc37c7
  hash: 6506015ef81b
approvedAt: '2026-12-09'
---
A thread no longer says **2 subagents need your input** after those questions were answered. When a worker asked you something and its coordinator answered for you by messaging the worker, the question card stayed open, so the coordinator's row stayed under **Needs you** with nothing to answer inside it. Agents now mark which questions a message answers, and those cards close; a message that leaves a question open tells the sending agent which ones are still waiting on you.
