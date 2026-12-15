---
title: Approve a worker once and the coordinator stops asking too
date: '2026-12-14'
version: 1.1.87
kind: fix
tags:
  - threads
  - assistant
platforms:
  - mac
  - windows
  - linux
summary: >-
  A worker's approval, question or blocker now counts only in that worker's
  thread. The coordinator no longer repeats it or stays under Needs you after
  you answer.
status: approved
source:
  pr: 1685
  commit: 83a63b06718a
  hash: 3260f6ca6861
approvedAt: '2026-12-15'
---
**A worker's approval no longer also blocks the coordinator.** When a worker waited for you, the coordinator was told to pass that on, wrote its own **Blockers** line ("On m4, open … and approve"), and stayed under **Needs you** until you replied there too, even after you approved in the worker. An approval, question or blocker now counts only in the thread that holds it. The coordinator no longer restates it, and a coordinator blocker that only links another thread is no longer counted or carried. The coordinator asks its own questions with a card, which your answer closes.
