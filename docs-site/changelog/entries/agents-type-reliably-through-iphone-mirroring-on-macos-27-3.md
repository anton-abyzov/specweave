---
title: Agents type reliably through iPhone Mirroring on macOS 27.3
date: '2026-12-21'
version: 1.3.22
kind: fix
tags:
  - computer-use
  - mobile
platforms:
  - mac
summary: >-
  Persi now closes the Mac's spelling suggestion over the phone before the next
  action and holds each key press, so typing and taps keep reaching the phone
  through iPhone Mirroring.
status: approved
source:
  pr: 1938
  commit: f58d77e4c908
  hash: 852a563d9aaa
approvedAt: '2026-12-21'
---
**Agents type reliably through iPhone Mirroring on macOS 27.3.** After the Mac showed a spelling suggestion over the phone, typing and taps could stop reaching the phone, and single key presses were sometimes lost. Persi now closes the suggestion before the next action, refuses a click aimed at the suggestion instead of tapping the phone under it, and holds each key press long enough for the phone to take it.
