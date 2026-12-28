---
title: See failed threads right below Needs you
date: '2026-12-26'
version: 1.3.40
kind: new
tags:
  - threads
platforms:
  - mac
  - windows
  - linux
summary: >-
  In the Threads pane, the Failed group now comes directly after Needs you,
  above Working and Waiting. A failure still never counts toward Needs you.
status: dropped
source:
  pr: 2102
  commit: c72ad953c877
  hash: e4013c76a04e
---
**See failed threads right below Needs you.** In the Threads pane, the **Failed** group now comes directly after **Needs you**, above **Working** and **Waiting**. A failure still never counts toward **Needs you**. Failures older than 7 days sit behind one **N older** line under the recent ones. The line starts folded in every new window and opens in place. The **Failed** count includes every failed thread, and a search or the unplanned-only list shows all of them as rows. Nothing is resolved, archived or hidden by age. [Failures older than 7 days](docs/internals/thread-status.md#failures-older-than-7-days).
