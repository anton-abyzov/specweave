---
title: Choose which machines get Persi pre-releases
date: '2026-12-17'
version: 1.3.1
kind: new
tags:
  - updates
  - machines
  - settings
platforms:
  - mac
  - windows
  - linux
summary: >-
  Turn on Include pre-releases for individual machines to get builds before they
  become the regular release. The setting is off by default.
status: approved
source:
  pr: 1752
  commit: 1a8c7adc83ef
  hash: 0fcce72e9451
approvedAt: '2026-12-18'
---
In **Settings > Machines > Updates**, turn on **Include pre-releases** on a machine’s card. Pre-releases may be unstable or incomplete. Windows and Linux apps rarely get builds earlier.

If you turn the setting off, Persi discards any pre-release it downloaded but hasn’t installed. Your installed version stays in place.
