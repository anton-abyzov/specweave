---
title: Say whose machine it is for every machine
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
  Who is it for now shows for every machine, including ones that joined with a
  join line. Someone else's machine gets no sign-ins, routines or your secrets.
status: approved
source:
  pr: 2222
  commit: 566ef1afd9ee
  hash: d35d533dcf12
approvedAt: '2026-12-29'
---
**Say whose machine it is for every machine.** **Settings > Machines > Who can run work here > Limits** now shows **Who is it for** on every row, also for a machine that joined with a join line. Before, such a machine had no choice there. Marking one as **Someone else's machine** turns off its sign-ins and routines and limits it to linked projects, unless you choose more. A machine marked that way also no longer gets your secrets from Persi: the live voice key, a copy of your GitHub sign-in, secret files in a folder copy, a Google Drive picker session, codes for your other machines or routine web addresses. It cannot change settings, use or allow Chrome, start a provider sign-in, add a cloud or SSH machine or approve a device here either, and its own live voice key and voice settings no longer replace yours. A machine you let use the terminal or run agents here can still read files, so allow that only for someone you trust. If an earlier version turned a machine back into **My machine**, mark it again here; Persi does not change it for you.
