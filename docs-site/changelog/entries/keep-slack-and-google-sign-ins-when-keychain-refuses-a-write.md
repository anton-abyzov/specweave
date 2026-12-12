---
title: Keep Slack and Google sign-ins when Keychain refuses a write
date: '2026-12-11'
version: 1.1.79
kind: fix
tags:
  - integrations
  - google
  - security
platforms:
  - mac
summary: >-
  When the macOS login Keychain is locked or denies a write, the app reads the
  secret file copy first, moves it into the Keychain when it can, and drops any
  unverified Keychain copy.
status: approved
source:
  pr: 1562
  commit: bfa805017a30
  hash: ae5ee9cce4ec
approvedAt: '2026-12-12'
---
**A Slack or Google sign-in is no longer lost after the macOS Keychain refuses a write.** When the login Keychain was locked or denied access while a token changed, the new token went to the app's secret file but the old one stayed in the Keychain, and the next start read the old one. The app now reads the file copy first, moves it into the Keychain when it can, and drops a Keychain copy it could not verify.
