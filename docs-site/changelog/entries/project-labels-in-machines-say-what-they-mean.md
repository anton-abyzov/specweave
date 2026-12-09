---
title: Project labels in Machines say what they mean
date: '2026-11-13'
version: 1.0.290
kind: improved
tags:
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  Coordinator here, Workers only and Not shared replace labels that described
  how a copy was made.
status: approved
source:
  pr: 350
  commit: 9711e0e0aaf6
  hash: 58534de2de26
approvedAt: '2026-12-09'
---
The label beside each project in Settings > Machines now says what it means. It shows which copy runs the project's coordinator, never how the copy was made, so **Main copy** is now **Coordinator here**, **Runs workers only** is **Workers only**, **Moving main copy** is **Moving coordinator**, and **This machine only** is **Not shared**, which no longer reads as if it meant the computer you are using. Two copies that never handed off no longer both claim the coordinator: the project's coordinator is the copy with the newest handoff, or the one linked first, and another copy that runs its own coordinator reads **Coordinator here too**. The folder now comes first on each line, after the card machine's color, with **also on** before the other machines' chips, so the path is clearly that card's own copy. The labels and their explanations are translated.
