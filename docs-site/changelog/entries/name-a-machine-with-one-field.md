---
title: Name a machine with one field
date: '2026-11-13'
version: 1.0.287
kind: improved
tags:
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  Rename machine asks for one name, shows the computer name under it, and
  suggests the chip name, such as M5, in one click.
status: approved
source:
  pr: 345
  commit: b306b595045a
  hash: 9dbee56dadea
approvedAt: '2026-12-09'
---
Naming a machine is now one field. **Rename machine** asks for a **Machine name**, the name Runs on, thread rows, the sidebar and your other devices show, with the computer's own name under it ("Computer name: Anton M5MAX PROLED, unchanged"), since renaming here never changes it. A Mac whose computer name holds its chip gets a one-click suggestion, **Use M5** in the dialog and **Call it M5** on the Settings > Machines card (only while no other machine goes by that name). A preview shows the Runs on chip and the narrow chip as you type. The 2 or 3 chip letters now follow a changed name, so typing M5 gives the chip M5 too, and the preview shows the change before you save; setting your own letters, color and icon moved under **Customize**. The dialog no longer opens with the name over its 16-character limit: a long computer name is cut at a word. When another machine already goes by the name you type, for example an old record of the same Mac, the dialog says so and points to Other machines, where you can remove it. Once named, the Machines card keeps the computer name in its details line.
