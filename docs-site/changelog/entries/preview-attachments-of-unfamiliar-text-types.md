---
title: Preview attachments of unfamiliar text types
date: '2026-12-20'
version: 1.3.20
kind: improved
tags:
  - attachments
platforms:
  - mac
  - windows
  - linux
summary: >-
  Attached files of types Persi does not recognize, such as .http, .gd or
  .bicep, now open as text instead of "No preview for this file". A binary or
  non-UTF-8 file shows a notice instead.
status: approved
source:
  pr: 1940
  commit: 9f0203aef7f5
  hash: e5ffaa81ce02
approvedAt: '2026-12-21'
---
**Preview attachments of unfamiliar text types.** Opening an attached file of a type Persi does not recognize, such as a `.http`, `.gd` or `.bicep` file, now shows its contents as text instead of **No preview for this file**. If the file holds binary data or is not UTF-8 text, the preview says so, and archives, Office documents and fonts still show no preview. CSV files sent as `application/csv` now open as a table, and `.apng` images open as images.
