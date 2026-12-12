---
title: Slack channel reads now say when a plan hides older messages
date: '2026-12-11'
version: 1.1.79
kind: fix
tags:
  - integrations
  - slack
platforms:
  - mac
  - windows
  - linux
summary: >-
  When Slack's plan hides older messages (about 90 days on free plans), channel
  reads now include a notice so agents do not report the channel as empty. Send
  checks also confirm the workspace first.
status: approved
source:
  pr: 1560
  commit: fe167efe3291
  hash: dbde74331aaf
approvedAt: '2026-12-12'
---
**Slack: a channel read now says when Slack's plan hides older messages.** On a free Slack plan, Slack returns only about the last 90 days, so a channel with older messages could read as empty. `studio_slack_read_channel` now sets `historyLimited` and adds a notice, so an agent no longer reports such a channel as empty. The send check also confirms the channel was found in the workspace the card was made for before the approval is used up.
