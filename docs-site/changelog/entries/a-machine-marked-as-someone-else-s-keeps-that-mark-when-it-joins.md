---
title: A machine marked as someone else's keeps that mark when it joins
date: '2026-12-29'
version: 1.3.52
kind: fix
tags:
  - machines
  - security
platforms:
  - mac
  - windows
  - linux
summary: >-
  Joining with a join line no longer turns a machine marked as someone else's
  back into My machine. Its limits, Stop and time limit hold until you change
  them.
status: approved
source:
  pr: 2216
  commit: df45a4a7831b
  hash: e51fa6a7230e
approvedAt: '2026-12-29'
---
**A machine marked as someone else's keeps that mark when it joins.** Joining with a join line turned the machine back into **My machine**, with all projects and all sign-ins. The mark, its limits, a **Stop** and a time limit now hold until you change them in **Settings > Machines > Who can run work here**. If the saved limits go missing or cannot be read, Persi refuses other machines' work instead of allowing everything.
