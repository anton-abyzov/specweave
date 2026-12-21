---
title: Linked machines check with Persi less often while idle
date: '2026-12-20'
version: 1.3.20
kind: improved
tags:
  - machines
  - remote-access
platforms:
  - mac
  - windows
  - linux
summary: >-
  A machine you deregister from another device now learns it within 60 minutes
  while idle, 10 minutes while a phone or browser is signed in, and 2 minutes
  with locked-phone voice on.
status: approved
source:
  pr: 1940
  commit: 9f0203aef7f5
  hash: 6adffe4cca86
approvedAt: '2026-12-21'
---
**Linked machines check with Persi less often while idle.** A machine you deregister from another device now learns it within 60 minutes while idle, within 10 minutes while a phone or browser is signed in to it through Persi, and within 2 minutes while locked-phone voice is on, instead of about 2 minutes. It also learns it at its next start, and its address stops working at once either way. When a machine's remote address cannot be set up, Persi now waits longer between retries, up to an hour. Background status checks skip machines checked recently, while opening or refreshing a list still checks every machine. [Manage or revoke access](https://github.com/anton-abyzov/persi/blob/main/docs/user/remote-access.md#manage-or-revoke-access).
