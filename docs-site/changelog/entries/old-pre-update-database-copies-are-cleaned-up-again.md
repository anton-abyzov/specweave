---
title: Old pre-update database copies are cleaned up again
date: '2026-12-10'
version: 1.1.72
kind: fix
tags:
  - updates
  - storage
platforms:
  - mac
  - windows
  - linux
summary: >-
  One copy moved to another drive no longer stops the cleanup of all the others.
  The check now runs hourly, keeps the two newest copies, and says why when it
  cannot run.
status: approved
source:
  pr: 1517
  commit: 5217a9851695
  hash: 31e25dacfe97
approvedAt: '2026-12-11'
---
**Old database copies made before updates are removed again.** One update receipt that pointed at a copy moved to another drive stopped the cleanup of every other copy, and nothing said so: one Mac kept six copies, 91 GB. That copy is now left alone and named in the receipt, and the rest are removed as before. The service also checks once an hour, not only during an update, and keeps the two newest copies plus any copy a held rollback or an unread failed install still needs. When the cleanup cannot run, the log and the receipt say why.
