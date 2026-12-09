---
title: Easier targets in Settings › Integrations
date: '2026-11-30'
version: 1.1.2
kind: improved
tags:
  - integrations
  - accessibility
platforms:
  - mac
  - windows
  - linux
summary: >-
  Buttons and links are at least 32 px tall at every width, long labels wrap,
  and unavailable rows dim only their controls.
status: approved
source:
  pr: 1063
  commit: 57c24bbb36b7
  hash: ca3d75bbe8cd
approvedAt: '2026-12-09'
---
Buttons and links in **Settings > Integrations** are now at least 32 px tall at every window width, so they are easier to hit; the machine picker in the "Set up on" line grew with them. A long device setup action, such as "Open Android Studio on <machine>" in German or Russian, now wraps inside its row on a narrow window instead of running past it. Under a settings row that is unavailable, only the controls dim; the words stay readable. A headless check now measures the four tabs for sideways overflow, clipped labels, small text, contrast, target height and keyboard use in English, German and Russian.
