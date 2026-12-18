---
title: Choose a model track for each routine
date: '2026-12-18'
version: 1.3.6
kind: new
tags:
  - routines
  - models
  - settings
platforms:
  - mac
  - windows
  - linux
summary: >-
  Choose Daily, Lightweight or Complex for a routine, or follow the project
  default. Persi checks model availability on every run, even in an existing
  thread.
status: approved
source:
  pr: 1787
  commit: 3cd7160715e3
  hash: 7cbe35ad3d8d
approvedAt: '2026-12-18'
---
Set the track in **Settings > Projects > Routines**. If a model reports a usage limit without a reset time, Persi skips it for 1 to 5 hours when choosing a model automatically.
