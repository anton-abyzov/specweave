---
title: A reinstalled machine no longer looks like two
date: '2026-11-13'
version: 1.0.289
kind: fix
tags:
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  After a reinstall or reset, the old record no longer poses as the live machine
  with a false Connection failed warning.
status: approved
source:
  pr: 351
  commit: 2cdb0cf7e47e
  hash: fd9c0a228acd
approvedAt: '2026-12-09'
---
A machine that joined SpecWithCode again under a new id (after a reinstall, a reset or a new data folder) no longer leaves its old record looking like the live machine. Settings > Machines used to show the old record with the machine's name, **Connection failed**, and a banner saying the machine "isn't on SpecWithCode Connect" with steps to link it again, though the machine was linked and working. Now the old record's card is marked **Old record**, says the machine joined again as a new one, and offers **Remove old record**, which forgets only that dead record on this device. The banner says the machine works as before and never asks to link it. A record is called old only when nothing still holds it (this app cannot reach it, this machine's list and your Connect account do not show it) and exactly one live machine has the same computer name; machines are still reached only by their id, and a name you gave them never decides it.
