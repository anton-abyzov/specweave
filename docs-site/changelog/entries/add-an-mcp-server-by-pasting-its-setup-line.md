---
title: Add an MCP server by pasting its setup line
date: '2026-11-29'
version: 1.0.471
kind: new
tags:
  - integrations
platforms:
  - mac
  - windows
  - linux
summary: >-
  Paste a web address, command or config block, or pick a popular server such as
  GitHub, Linear or Notion, and Persi fills in the rest.
status: approved
source:
  pr: 1048
  commit: aca40f455557
  hash: b7d25a399618
approvedAt: '2026-12-09'
---
Adding an MCP server no longer starts from a raw form. In Settings > Integrations > MCP servers, **Add a server** takes what the server's setup page gives you (a web address, a command, a `claude mcp add` or `codex mcp add` line, or a JSON or TOML settings block) or one click on a known server under **Popular servers**: Higgsfield, GitHub, Linear, Notion, Sentry, Context7 and Figma, each checked against the vendor's own page. A summary shows the name, whether it is a **Web address** or a **Program on this machine**, and secrets as masked fields; what cannot be added (SSE servers, options or keys only one tool understands) is refused with the reason. **Which AI tools get it** ticks every tool on the machine that can take it, now including **Antigravity**, and **Also add on** adds it to your other machines in the same step: every machine shows its own files before **Save** and its own result and **Undo** after, and a machine that is offline, too old to preview or closed to your sign-in is listed with its reason and never written to. A server that duplicates Chrome, computer use, the in-app browser or simulators says so first. The last step shows the sign-in command for each tool with **Copy**. **Enter details by hand** is still there. Translated in every app language. See docs/connections-library.md.
