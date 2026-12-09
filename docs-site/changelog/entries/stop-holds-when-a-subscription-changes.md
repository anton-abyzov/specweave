---
title: Stop holds when a subscription changes
date: '2026-11-24'
version: 1.0.424
kind: fix
tags:
  - threads
  - usage
platforms:
  - mac
  - windows
  - linux
summary: >-
  A subscription change no longer restarts an idle thread you stopped after it
  reported a usage limit.
status: approved
source:
  pr: null
  commit: 51c9a591a3ef
  hash: 2325cb022b41
approvedAt: '2026-12-09'
---
A subscription change now respects Stop on an idle thread whose last report named a usage limit.
