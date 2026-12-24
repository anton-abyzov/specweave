---
title: Persi opens when you sign in to your Mac
date: '2026-12-24'
version: 1.3.30
kind: fix
tags:
  - machines
  - settings
platforms:
  - mac
summary: >-
  Persi now adds itself to Login Items and opens after each sign-in, so threads,
  routines and remote access come back after a restart. Turn it off in Settings
  > Machines > Updates.
status: approved
source:
  pr: 1968
  commit: 549db4141117
  hash: 5f49eccf3197
approvedAt: '2026-12-24'
---
**Persi opens when you sign in to your Mac.** After a restart, Persi stayed closed until you opened it yourself, so threads, routines and remote access stayed offline. The installed Mac app now adds itself to **Login Items** the first time this version runs and opens after each sign-in. To turn this off, use **Settings > Machines > Updates > Open Persi when you sign in** or System Settings. Persi keeps that choice through updates. If macOS blocks the login item, the setting says so and opens Login Items for you. Persi also waits for a background service that is still starting after a restart, instead of starting a second server beside it. After a hard restart or a power cut, Persi no longer refuses to start with "already running" when another program has taken its old process number.
