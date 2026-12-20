---
title: Avoid adding the same MCP server twice
date: '2026-12-19'
version: 1.3.17
kind: new
tags:
  - integrations
  - claude-code
platforms:
  - mac
  - windows
  - linux
summary: >-
  After Check connectors, Persi flags servers Claude Code already gets from your
  claude.ai account, in the server list and when you review an add. Sign in once
  on a web server's row lists each command.
status: approved
source:
  pr: 1919
  commit: 28886740b3f8
  hash: 9829776abbff
approvedAt: '2026-12-20'
---
**Avoid adding the same MCP server twice.** Select **Check connectors** to see which servers Claude Code already has through your claude.ai account. The server list and the review step of an add then flag any match on that machine. Open **Sign in once** on a web server's row to copy each tool's sign-in command.
