---
title: Pick a model on iPhone in one tap
date: '2026-11-24'
version: 1.0.417
kind: improved
tags:
  - mobile
  - models
platforms:
  - ios
summary: >-
  The model chip opens one searchable list, with the current model and its
  family first, in place of menus inside menus.
status: approved
source:
  pr: 854
  commit: 5420f6b6f8cb
  hash: 89fb6f2639bc
approvedAt: '2026-12-09'
---
Choosing a model on iPhone is now one tap and one list. The model's name in the chip above the message box opens a **Model** sheet in place of the menus inside menus, where a long list of providers covered the chat, had no search and jumped back to the top while a reply streamed. The model the next message runs on comes first with its family, so a thread on Wonder 1.0 shows Wonder Full 1.0 next to it and a thread on Opus 5.5 shows Opus through every provider that serves it. Below that are the models you picked recently on this phone, then every provider on the thread's machine with its logo and model count; the thread's own provider starts open. One search covers models and providers: only matches are listed with the match highlighted, vendor names work ("anthropic", "github"), "fast", "cheap", "smart", "1m" and "latest" filter, and a typo falls back to **No exact match. Closest**. Reasoning, Ultracode, fast mode and access stay in the options menu on the right of the same chip. That menu and a thread's **…** menu no longer rebuild while the chat updates behind them, so they keep their scroll position.
