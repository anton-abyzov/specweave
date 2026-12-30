---
title: The ElevenLabs key you enter on iPhone goes to the computer shown
date: '2026-12-30'
version: 1.3.54
kind: fix
tags:
  - mobile
  - voice
platforms:
  - ios
summary: >-
  With several linked computers, the ElevenLabs voice setting on iPhone now
  reads and saves the key on the computer it names, the one that speaks the
  replies.
status: approved
source:
  pr: 2251
  commit: 8756ff7135e5
  hash: f166e72ea996
approvedAt: '2026-12-30'
---
**The ElevenLabs key you enter on iPhone goes to the computer shown.** With Persi linked across several computers, **Settings > Voice > ElevenLabs voice for replies** named one computer but could read and save the key and voice on another one of yours, the one live talk was using. It now always uses the computer it names, which is the one that speaks the replies. If replies still use the phone's own voice, open this setting and check that the key is saved there.
