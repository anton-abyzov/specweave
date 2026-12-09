---
title: The machine and model stay readable under the message box
date: '2026-11-13'
version: 1.0.284
kind: improved
tags:
  - threads
platforms:
  - mac
  - windows
  - linux
summary: >-
  In a narrow thread the line wraps, keeping Runs on and the model first instead
  of cutting them.
status: approved
source:
  pr: 333
  commit: d753b8fc7c56
  hash: 8b9fc9a3464f
approvedAt: '2026-12-09'
---
The line under the message box now keeps the machine and the model readable first. **Runs on linux-mini** and the model sit side by side at the start of the line and are no longer cut to make room for the rest: in a narrow thread the line wraps, with the machine and the model on the first row and Voice, attach, Skills and Send on the second, so a phone-width thread reads "Runs on linux-mini · Opus 5.5" where it used to read "Runs on linux-mini · Op". Voice and Skills are now icon buttons (their tooltips name them and the skill count), Send shows the machine's short label ("LM") instead of "Send to linux-mini" in a message box under 720 px wide, and the coordinator's run state is a dot with a tooltip that keeps its words only for **Needs you** and **Run failed**. On a project page the coordinator's machine and model share the first row. The thin bar across the top of the window is gone: it took the machine of whichever thread was open on the right, so an M4 coordinator next to a linux-mini thread showed linux-mini's color over both. Each pane now draws its own machine's color down its leading edge, and a thread's message box keeps its machine-colored border while a banner such as "Resume with less context" sits above it.
