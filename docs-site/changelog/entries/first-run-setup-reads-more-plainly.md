---
title: First-run setup reads more plainly
date: '2026-11-19'
version: 1.0.370
kind: improved
tags:
  - getting-started
platforms:
  - mac
  - windows
  - linux
summary: >-
  Nothing is cut off on a narrow window, the ready line sits above the buttons,
  and closed rows say their state in words.
status: approved
source:
  pr: null
  commit: 76831d1e37b0
  hash: d681f4cbf718
approvedAt: '2026-12-09'
---
First-run setup reads more plainly. On a narrow window the language picker in the header wraps under **Star on GitHub** instead of running off the edge. The Agents step's line saying whether an agent is ready now sits above the footer buttons, and the agents and the Models block scroll with the step instead of inside a box of their own, so nothing is cut off. Closed Access rows say their state in words: **Not set up** or **Waiting for Chrome…** beside **Set up**, and **Not allowed** beside **Allow**. Opening **Full Disk Access for agents (optional)** now closes the row that was open, like every other row. A footer button that is off or busy, such as **Import 0 projects**, no longer shows the Enter key. With several Chrome profiles none starts picked, and **Add to Chrome** waits until you pick the one where your accounts are signed in. With nothing to import, Projects says **No existing agent projects found.**
