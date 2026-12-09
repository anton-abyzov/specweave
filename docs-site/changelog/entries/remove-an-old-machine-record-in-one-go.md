---
title: Remove an old machine record in one go
date: '2026-11-21'
version: 1.0.406
kind: fix
tags:
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  Remove on a wiped or reinstalled Mac's old card now clears it fully, so it no
  longer comes back as Old record.
status: approved
source:
  pr: 499
  commit: d1eef5943b98
  hash: 623dee0ae7f3
approvedAt: '2026-12-09'
---
Removing the old record of a machine that joined again (a wiped or reinstalled Mac) now clears it in one go. **Remove** on its card in Settings > Machines used to take it off this machine's list but leave this app's saved connection to it, so the card came back as **Old record** and needed a second **Remove old record**. The notice afterwards now names the record by the name it showed (**m5**), not the computer name it shares with the new install, and says nothing is left to revoke there if the old install was wiped, and what stays valid if it was not. The confirmation says when the saved connection goes too. For a machine that is only offline, the notice still says what stays valid there, without a session id, and how to end it sooner from that machine.
