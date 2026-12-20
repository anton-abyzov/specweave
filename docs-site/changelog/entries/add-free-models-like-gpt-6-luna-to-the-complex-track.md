---
title: Add free models like GPT-6 Luna to the Complex track
date: '2026-12-19'
version: 1.3.15
kind: improved
tags:
  - models
  - settings
platforms:
  - mac
  - windows
  - linux
summary: >-
  Free models such as GPT-6 Luna can now go on the Complex track. When Complex
  falls back to Daily, free models on Daily are used in Daily's order.
status: approved
source:
  pr: 1913
  commit: 176b5a61700d
  hash: '536868599923'
approvedAt: '2026-12-20'
---
**Add free models like GPT-6 Luna to the Complex track.** Free models such as GPT-6 Luna can now be added to the Complex track and picked for complex work. When Complex falls back to Daily, they are used in Daily's configured order. Sources billed per use and open-model routes are still skipped automatically, and Review still rejects free models.
