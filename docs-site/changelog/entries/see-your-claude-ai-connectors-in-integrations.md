---
title: See your claude.ai connectors in Integrations
date: '2026-11-30'
version: 1.1.2
kind: new
tags:
  - integrations
  - claude-code
platforms:
  - mac
  - windows
  - linux
summary: >-
  MCP servers now lists the connectors Claude Code gets from your claude.ai
  account, with their sign-in state on each machine.
status: approved
source:
  pr: 1079
  commit: 685025e9b300
  hash: c4db575db96d
approvedAt: '2026-12-09'
---
**Settings > Integrations > MCP servers** now lists the connectors Claude Code gets from your claude.ai account, in a group named **From your claude.ai account (<machine>)**. These never appear in a settings file, so the list used to miss them. Press **Check connectors** to read them: nothing is read when the page opens, because the read makes Claude Code contact each of its servers. Each one then shows its name, the host of its address and **Connected**, **Needs sign-in**, **Not responding** or **Not checked**, as Claude Code on that machine reports it, with the time of the read and **Check again**. One that needs sign-in shows **Sign in once** with the command to run in a terminal on that machine and **Copy**. The group is read-only: add or remove a connector at claude.ai > Settings > Connectors. Another machine can be signed in to another account, so each machine has its own group. Translated in every app language. See docs/connections-library.md.
