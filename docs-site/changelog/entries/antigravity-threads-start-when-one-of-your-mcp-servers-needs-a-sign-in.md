---
title: Antigravity threads start when one of your MCP servers needs a sign-in
date: '2026-12-21'
version: 1.3.22
kind: fix
tags:
  - integrations
  - threads
platforms:
  - mac
  - windows
  - linux
summary: >-
  With Load my Antigravity MCP servers on, Persi now skips any remote server
  that refuses a connection, such as one needing a sign-in, so Antigravity
  threads start instead of failing with "Unauthorized".
status: approved
source:
  pr: 1945
  commit: 347cd7744dda
  hash: 8a9b551b8a03
approvedAt: '2026-12-21'
---
**Antigravity threads start when one of your MCP servers needs a sign-in.** With **Load my Antigravity MCP servers** on, Persi now checks each remote server before a session starts and leaves out any that refuses a connection, such as a server that needs a sign-in Persi's Antigravity profile does not have. Before, the Antigravity agent stopped the whole thread with an "Unauthorized" error. Your other servers and Persi's own tools still load.
