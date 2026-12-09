---
title: 'Agents can tap, type and scroll on your iPhone'
date: '2026-11-20'
version: 1.0.398
kind: new
tags:
  - mobile
  - computer-use
platforms:
  - mac
  - ios
summary: >-
  Through Apple's iPhone Mirroring, agents use the same computer tools they use
  on the Mac, with taps and typing that land.
status: approved
source:
  pr: null
  commit: d036f5a3f449
  hash: 28caf744cc60
approvedAt: '2026-12-09'
---
Agents can now tap, type and scroll on your iPhone through Apple's iPhone Mirroring app, with the same `computer_*` tools they use on the Mac. Before, a click on the iPhone Mirroring window often did nothing and typing worked only with the pointer inside it. Now a tap or scroll on its window brings iPhone Mirroring to the front and waits for it, a tap holds the button for a moment as a finger does, and keys and typing go to the phone, with the pointer inside its window, while iPhone Mirroring is in front. Text is typed key by key because a paste does not reach the phone: only what a US keyboard can type works, at most 1,000 characters a call, and other text is refused before anything is typed. If another app comes forward partway, the rest is not sent. `computer_scroll` now tells agents that one notch moves a phone list about 2.5 points, so they pass 20 to 40. `scripts/computer-use/iphone-mirroring-check.mjs` checks it on a real phone (20 taps, typing and scrolling), and calls a run invalid when the phone is paused or another app's window lies over iPhone Mirroring. See docs/user/computer-use.md.
