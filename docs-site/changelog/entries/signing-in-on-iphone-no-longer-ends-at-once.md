---
title: Signing in on iPhone no longer ends at once
date: '2026-12-29'
version: 1.3.53
kind: fix
tags:
  - mobile
platforms:
  - ios
summary: >-
  A computer's late refusal from before you signed in on iPhone could end your
  new sign-in right away. Persi now ignores refusals from before a sign-in.
status: approved
source:
  pr: 2235
  commit: 86f2e0928b99
  hash: 142ad226f4ab
approvedAt: '2026-12-30'
---
**Signing in on iPhone no longer ends at once.** When a computer's connection was refused because nobody was signed in, and you signed in at the same moment, the late refusal could mark your new sign-in as ended. A refusal from before a sign-in is now ignored.
