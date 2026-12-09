---
title: Overview names machines and says what each is doing
date: '2026-11-15'
version: 1.0.312
kind: improved
tags:
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  Rows show each machine's short name in its color, and a machine row says
  whether it is online, catching up or connecting.
status: approved
source:
  pr: 441
  commit: 27d549be326e
  hash: e2cd682be103
approvedAt: '2026-12-09'
---
Overview now names machines the way the rest of the app does and says what each one is doing. Chat rows, project rows and the Machines list show a machine's short name in its color (**m4**, **linux-mini**) with the computer's own name in a tooltip, where they used to print the host name ("ministorm", "Anton's MacBook M4MAX"). A machine row shows its icon in its color, whether it is online, catching up, connecting or not reachable, what runs there ("2 working · 5 projects"), and its version with **update available** or **current**. A saved machine that does not answer now reads **Can’t reach it · retrying** with **Chats and projects not counted**, not "Reconnecting · 0 projects". The status chip on a working chat says the step in words (**Running a command · 12m**, **Waiting on another thread · 3h 0m**) and keeps the command itself for the tooltip; a machine on an older version gets the same words. **Needs you** no longer stays on "Reading your chats…" while one saved machine cannot be reached: after two tries the page counts the machines that answered and says which one it is still reading. In the side column Projects come first, then **Personal assistant** in its own bordered block, then Machines. The slow-request notice and the provider updates list use the short names too.
