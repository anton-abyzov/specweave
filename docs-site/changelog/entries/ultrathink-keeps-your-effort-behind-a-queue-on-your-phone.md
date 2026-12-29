---
title: Ultrathink keeps your effort behind a queue on your phone
date: '2026-12-29'
version: 1.3.52
kind: fix
tags:
  - mobile
  - models
platforms:
  - ios
  - android
summary: >-
  Picking Ultrathink on iPhone or Android while a message for another model is
  queued no longer resets the thread's effort to the model's default.
status: approved
source:
  pr: 2226
  commit: a75beeddb17f
  hash: b845906b8fad
approvedAt: '2026-12-29'
---
**Ultrathink keeps your effort behind a queue on your phone.** Picking **Ultrathink** in the iPhone or Android app while a message for another model was queued set the thread's effort back to the model's default. It now keeps the effort you had. The model picker's note about background work also names the work when there is more than one piece of it, instead of only counting it.
