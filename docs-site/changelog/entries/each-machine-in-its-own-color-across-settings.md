---
title: Each machine in its own color across Settings
date: '2026-11-13'
version: 1.0.289
kind: improved
tags:
  - machines
  - settings
platforms:
  - mac
  - windows
  - linux
summary: >-
  Machine cards, project copies and permission pills use the same color the
  sidebar and message box already use.
status: approved
source:
  pr: 349
  commit: 8d66a1320d2d
  hash: 5cabbd5238e4
approvedAt: '2026-12-09'
---
Settings now shows each machine in its own color wherever it names one, the color the sidebar and the message box already use. In Settings > Machines the machine cards and the This machine card wear it on their left edge and on the machine's icon, project copies and same-account lines show colored machine chips, and **Who can start work where** pills put a small square of each machine's color before its name. The Connections list, the fleet list and the handoff target menus do the same. Press a machine's colored icon to change its color right there: the eight colors open in a small panel, each with the letters of the machines that already wear it (**M1** under Teal), and a pick saves at once and reaches your other devices. The name, chip letters and icon stay as they were. The machine's name always shows beside its color. Machines known only from the fleet list now count when default colors are handed out, so two machines no longer start with the same color while fewer than nine are known, and a machine keeps one color in Settings, the sidebar and the message box.
