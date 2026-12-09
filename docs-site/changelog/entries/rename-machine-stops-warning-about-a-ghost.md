---
title: Rename machine stops warning about a ghost
date: '2026-11-14'
version: 1.0.296
kind: fix
tags:
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  A leftover name from a reinstalled machine no longer blocks a rename or shifts
  the suggested chip name.
status: approved
source:
  pr: 377
  commit: f565b561991a
  hash: 91e4f238a2c6
approvedAt: '2026-12-09'
---
**Rename machine** no longer warns about a machine that is not there. A machine that joined SpecWithCode again under a new id left its old id's name in the synced settings, and the dialog counted that leftover as another machine: on a machine already called "m5" it offered **Use M5**, then said "Another machine is already called m5", and previewed the narrow chip as **M2** because the leftover took **M5**. Only machines this device knows now count, those connected, saved here or listed by a fleet: a name left behind by a dead record holds no name and takes no chip letters, in the dialog or anywhere chips are shown, and a record removed here stops holding either at once. Changing only the case of the machine's own name is never a clash, and **Use M5** shows only when it changes the name. When a real machine already has the name, the warning names it by its computer name and says whether it can connect. When it is a record of this same computer, the warning says so; it offers **Remove old record** in place only when the record is proven old by the same check the machine cards use (it can't connect, and the computer is alive under its new id), never for a record that is only reconnecting.
