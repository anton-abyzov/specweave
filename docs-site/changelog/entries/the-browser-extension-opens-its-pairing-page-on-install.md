---
title: The browser extension opens its pairing page on install
date: '2026-11-18'
version: 1.0.366
kind: improved
tags:
  - browser
platforms:
  - mac
  - windows
  - linux
summary: >-
  Version 1.0.7 opens with the code field ready, and each profile gets a name
  agents can tell apart.
status: approved
source:
  pr: null
  commit: b5629f6981be
  hash: 771f0c3a3dee
approvedAt: '2026-12-09'
---
SpecWithCode Browser 1.0.7 opens its own pairing page when you first install it, with the code field ready, so nobody has to find the icon behind Chrome's Extensions menu. A profile has no default name any more: the field starts empty with **Personal**, **Work** and **Agents** to pick from, and Pair stays off until there is a name. A profile already paired as "Chrome" or "Chrome (2)" asks for a name agents can tell apart, and a profile paired with another computer says so before pairing here replaces it. An update or a browser restart opens nothing.
