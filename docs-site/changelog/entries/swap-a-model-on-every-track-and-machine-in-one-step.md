---
title: Swap a model on every track and machine in one step
date: '2026-11-30'
version: 1.1.2
kind: new
tags:
  - models
  - settings
platforms:
  - mac
  - windows
  - linux
summary: >-
  Replace a model in Settings › Models moves every Daily, Complex and Review row
  to the new release, previews each change and keeps Undo.
status: approved
source:
  pr: 1061
  commit: 83e5a15f67f4
  hash: 18982d7cddcb
approvedAt: '2026-12-09'
---
**Replace a model…** in Settings > Models swaps one model for another on every saved Daily, Complex and Review row in one step, for example GPT-6.1 Sol to GPT-6.2 Sol. It covers this machine's lists and every project list that overrides them, on this machine only or on every machine. Before anything changes it shows, per machine, each row that changes (track, list, position) and each row it keeps, with the reason: the source there does not list the new model, the new model is billed per token there, or a free model does not belong on that track. Each row keeps its place, source and effort. Ultracode stays only where the new model offers it. A list that already had the new model keeps one copy. Built-in lists are left alone because they already follow the newest release. Each machine is changed through its own settings, so lists that differ between machines are never overwritten with one list, and **Undo** puts every list back. A machine that is offline, or one this window cannot change settings on, waits. It gets the change when it next connects to this app, checked against its lists at that time. Waiting changes can be cancelled in the same dialog and are dropped after 30 days. When a saved row's source lists a newer release billed the same way, the page says so ("GPT-6.2 Sol is out. 2 rows still name GPT-6.1 Sol.") with **Replace…**, which opens the dialog with both models filled in. Nothing changes until you press **Replace**.
