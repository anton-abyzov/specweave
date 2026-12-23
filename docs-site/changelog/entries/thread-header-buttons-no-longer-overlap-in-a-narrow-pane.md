---
title: Thread header buttons no longer overlap in a narrow pane
date: '2026-12-22'
version: 1.3.25
kind: fix
tags:
  - threads
platforms:
  - mac
  - windows
  - linux
summary: >-
  In a narrow thread pane, header controls no longer sit on top of each other.
  As space runs out, they move into the thread's ... menu, and choosing one
  there opens it under the menu.
status: approved
source:
  pr: 1960
  commit: b60279490a0f
  hash: a51f75feaed3
approvedAt: '2026-12-23'
---
**Thread header buttons no longer overlap in a narrow pane.** In a narrow thread pane, most often on Windows where the window buttons take part of the row, the subagents chip could sit on top of the **Models, reviews and skills** button. The header now keeps every control in its own space on Windows, macOS and Linux. As the pane narrows, **Models, reviews and skills** and **Artifacts** move into the thread's **...** menu first, then the replies menu and **Resolve**, and in the narrowest pane the subagents chip. Choosing one there opens it under the menu.
