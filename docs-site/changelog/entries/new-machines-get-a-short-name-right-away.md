---
title: New machines get a short name right away
date: '2026-11-16'
version: 1.0.324
kind: improved
tags:
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  A Mac nobody has named shows its chip, such as M5, everywhere from the start,
  with the computer name kept in Settings › Machines.
status: approved
source:
  pr: null
  commit: 22d30dae045b
  hash: 655d2e9db435
approvedAt: '2026-12-09'
---
A new machine now shows a short name from the start. A Mac nobody has named takes the chip in its computer name, so "Anton M5MAX PROLED" shows as **M5** in Runs on, thread rows, the sidebar, the machine menu and on every paired device, with the computer name kept under it in Settings > Machines. Before, it showed the whole computer name until someone renamed it. The name it gives itself never overrides a name a person chose on any machine, a machine whose computer name holds no chip (such as linux-mini) keeps it, and it keeps its computer name while another machine you have shows the same short name or would take it (two M5 Macs, or the old record of a Mac that joined again), so two machines never share a name nobody chose. **Rename** is still how you change it; its field is now called **Short name**.
