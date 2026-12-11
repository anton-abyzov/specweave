---
title: 'See each phone once in Settings, with every app it runs'
date: '2026-12-11'
version: 1.1.76
kind: improved
tags:
  - machines
  - settings
platforms:
  - mac
  - windows
  - linux
  - ios
  - android
summary: >-
  A phone with Persi and Persi Dev, or an earlier install, shows as one row with
  a line per app, its version, last seen and its own Remove.
status: approved
source:
  pr: 1544
  commit: 230e033c2844
  hash: a93bb4351fec
approvedAt: '2026-12-11'
---
Settings shows each phone once when it has both Persi and Persi Dev, or an earlier install, and each app can still be removed on its own. The phone's row lists one line per app with its version, when it was last seen and its own **Remove**, and Settings > Machines counts the phone once ("Phone: 1 linked"). Phones group only once their apps update to send the phone hint; until then each install keeps its own row.
