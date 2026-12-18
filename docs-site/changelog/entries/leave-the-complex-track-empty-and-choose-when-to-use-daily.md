---
title: Leave the Complex track empty and choose when to use Daily
date: '2026-12-18'
version: 1.3.6
kind: improved
tags:
  - models
  - settings
platforms:
  - mac
  - windows
  - linux
summary: >-
  Removing the last Complex model now leaves the track empty. Choose whether
  work goes to Daily or waits for a Complex model or one you name.
status: approved
source:
  pr: 1799
  commit: 52815f0a036e
  hash: 8c6333695a1a
approvedAt: '2026-12-18'
---
In **Settings > Models > Tracks**, remove the last model from Complex. Select **Use the built-in order** to restore the original models.

**Use Daily when Complex has no model** is on by default. Persi tries the first available Daily model, skipping free models and sources billed per use. Turn it off to wait for a Complex model or a model you name.
