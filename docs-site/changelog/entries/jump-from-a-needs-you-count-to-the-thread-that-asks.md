---
title: Jump from a Needs you count straight to the thread that asks
date: '2026-12-14'
version: 1.1.87
kind: improved
tags:
  - threads
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  Each waiting worker gets a pill in the threads pane header that opens it,
  including workers on other machines. The coordinator says how many threads
  need you.
status: approved
source:
  pr: 1685
  commit: 83a63b06718a
  hash: 49bdc6c020e3
approvedAt: '2026-12-15'
---
**One press from a "needs you" count to the thread that asks.** Each worker that waits for you gets a pill in the threads pane header that opens it, the project row's badge opens the first one, and the coordinator's composer says how many threads need you. A worker on another machine whose thread is not loaded on this one is now counted and gets a pill too, with its machine named, and is noticed about 15 seconds after the next check instead of after a second two-minute wait. Where a machine's workers could not all be read, the header names that machine instead of saying "partial".
