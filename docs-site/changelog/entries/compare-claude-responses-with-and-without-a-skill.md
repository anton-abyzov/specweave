---
title: Compare Claude responses with and without a skill
date: '2026-12-18'
version: 1.3.7
kind: new
tags:
  - skills
  - models
  - settings
platforms:
  - mac
  - windows
  - linux
summary: >-
  Run the same test cases on the same Claude model with and without a skill. See
  how often Claude loaded the skill and how much its answers varied.
status: approved
source:
  pr: 1801
  commit: 1a2d445232a4
  hash: bb5f14b95fb8
approvedAt: '2026-12-19'
---
In **Settings > Skills**, open a skill and select **Evals**. Write your own cases or ask a model to draft them, then check the expected answers before comparing results.

You can also compare the time and output tokens per call.
