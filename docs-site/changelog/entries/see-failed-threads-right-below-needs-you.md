---
title: See failed threads right below Needs you
date: '2026-12-20'
version: 1.3.20
kind: improved
tags:
  - threads
platforms:
  - mac
  - windows
  - linux
summary: >-
  In the Threads pane, the Failed group now comes directly after Needs you,
  above Working and Waiting. Failures older than 7 days fold behind one N older
  line.
status: approved
source:
  pr: 1940
  commit: 9f0203aef7f5
  hash: 19c62fee5ff2
approvedAt: '2026-12-21'
---
**See failed threads right below Needs you.** In the Threads pane, the **Failed** group now comes directly after **Needs you**, above **Working** and **Waiting**. A failure still never counts toward **Needs you**. Failures older than 7 days sit behind one **N older** line under the recent ones. The line starts folded in every new window and opens in place. The **Failed** count includes every failed thread, and a search or the unplanned-only list shows all of them as rows. Nothing is resolved, archived or hidden by age. [Failures older than 7 days](https://github.com/anton-abyzov/persi/blob/main/docs/studio/thread-status.md#failures-older-than-7-days).
