---
title: Automatic reviews now cover work handed to workers
date: '2026-12-10'
version: 1.1.67
kind: improved
tags:
  - reviews
  - threads
  - settings
platforms:
  - mac
  - windows
  - linux
summary: >-
  With automatic review on, workers the coordinator launches and tasks handed
  out with delegate_task are now reviewed too. Work a routine started still is
  not. It stays one review per increment.
status: approved
source:
  pr: 1441
  commit: 9a8abdc9539d
  hash: 6012a03810a0
approvedAt: '2026-12-10'
---
**Review each finished increment automatically** now also covers work handed on from a thread you started: a worker the coordinator launched and a task handed out with `delegate_task`. Until now only a thread you typed in yourself was reviewed, so most coordinator work finished without one. Work a routine started is still not reviewed. It stays one review per increment, and none starts while a review the thread asked for is running or when the same commit already has a recorded review by another model family.
