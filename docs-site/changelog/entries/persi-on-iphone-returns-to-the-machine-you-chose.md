---
title: Persi on iPhone returns to the machine you chose
date: '2026-12-21'
version: 1.3.24
kind: fix
tags:
  - machines
  - mobile
platforms:
  - ios
summary: >-
  Tap a machine in Persi's list to choose it for this phone. If it is offline,
  another machine answers and the chat says so. The chat returns to your machine
  once it reconnects.
status: approved
source:
  pr: 1953
  commit: 142f90e86f83
  hash: 1f60fd10aad4
approvedAt: '2026-12-22'
---
**Persi on iPhone returns to the machine you chose.** In Persi's machine list, tapping a machine now chooses it for this phone. If that machine is offline, Persi answers from another one and the chat says so, for example "Laptop is offline, Persi is answering from Studio". When your machine is connected again the open chat goes back to it by itself, after any text in the message field is sent or cleared and any running reply has finished. Before, the chat stayed on the other machine until you opened Persi again. After the app comes back from the background, Persi no longer changes machines before your machine has been tried, and it never changes machines while the app is in the background.
