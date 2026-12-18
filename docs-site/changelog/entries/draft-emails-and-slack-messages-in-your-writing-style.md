---
title: Draft emails and Slack messages in your writing style
date: '2026-12-17'
version: 1.3.1
kind: new
tags:
  - assistant
  - integrations
  - slack
  - settings
platforms:
  - mac
  - windows
  - linux
summary: >-
  Persi can learn from your sent emails and Slack messages on this machine. You
  can edit the style guide, remove examples or delete your profile.
status: approved
source:
  pr: 1740
  commit: 9cb092890b05
  hash: 739cc312d9cc
approvedAt: '2026-12-18'
---
In **Settings > Persi > Writing style**, turn on **Reference my writing style** and select **Learn now**. Persi analyzes up to 50 emails you sent and 60 of your own Slack channel messages locally, without using a model.

Persi keeps a short guide and up to 6 sanitized examples each for email and chat. Agents use them when drafting messages for you. You still approve every send.
