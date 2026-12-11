---
title: Let agents read Slack and post messages you approve
date: '2026-12-11'
version: 1.1.77
kind: new
tags:
  - integrations
  - settings
platforms:
  - mac
  - windows
  - linux
summary: >-
  Connect your own Slack app in Settings > Integrations > Slack. Agents can
  search and read channels, never direct messages, and post only after you
  choose Send on a card.
status: approved
source:
  pr: 1548
  commit: dc97fd3942c9
  hash: dd15d5c571dc
approvedAt: '2026-12-11'
---
**Slack: agents can search and read your channels, and post a message you approve.** Open **Settings > Integrations > Slack**, create your own Slack app from the prefilled manifest link, paste its Client ID and sign in. Nothing is registered under Persi and there is no client secret: the app asks Slack for a user token with seven scopes, each listed with its reason in the tab, and the token stays in the macOS Keychain (or the host's secret store elsewhere). Personal projects can read as soon as you connect; other projects start with no access, and sending is a separate switch. Agents get `studio_slack_status`, `studio_slack_search` (up to 20 hits), `studio_slack_read_channel` and `studio_slack_read_thread` (up to 100 messages), and `studio_slack_propose_send`, which shows the exact text on a card. `studio_slack_send_message` posts it once, as you, only after a person chooses **Send**; an agent, a timer or Full access cannot. Direct messages are never read, work from another machine can never send, and a Team rules file can turn Slack off with `tools.slack`. One workspace per machine.
