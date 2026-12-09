---
title: Restart to update shows what it would interrupt
date: '2026-11-13'
version: 1.0.283
kind: improved
tags:
  - updates
  - threads
platforms:
  - mac
  - windows
  - linux
summary: >-
  It lists each running thread with what it is doing, and offers Wait until
  quiet as the default.
status: approved
source:
  pr: 269
  commit: 4096042cd1d4
  hash: 5547a13c37e2
approvedAt: '2026-12-09'
---
Restart to update lists the threads it would cut off again, and keeps the list current. Each running thread is one row with what it is doing now (its current command or tool), its project and the machine it runs on; click a row to open that thread. A count sits above the list, and finished threads leave it while the question is open. The question now offers **Wait until quiet** (the default, picked by Enter), **Restart now** and **Later** from the sidebar button, the update pill, the menu, Settings and the first-run notice, also when the service on this machine updates first, which before asked "Stop running work and update now?" in text with no list and no way to wait. Wait until quiet then also waits for open terminals and folder copies when the service updates. A notice's **Try again**, and Settings in a browser, show the same list with **Restart now** and **Later**. Updating another machine from Settings > Machines or the sidebar shows the same list for that machine; Wait until quiet there updates it once nothing there would be cut off, never forcing, and closing its notice cancels the wait.
