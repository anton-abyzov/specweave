---
title: Enter no longer imports projects by surprise
date: '2026-11-19'
version: 1.0.385
kind: fix
tags:
  - getting-started
platforms:
  - mac
  - windows
  - linux
summary: >-
  On the Projects step of setup, focus stays on Do not import projects, so Enter
  goes on without importing anything.
status: approved
source:
  pr: null
  commit: bc5caf4ae54f
  hash: c85f9d0dbaae
approvedAt: '2026-12-09'
---
On the Projects step of first-run setup, Enter no longer imports your projects when their search finishes while the step is open. The **Import** button that appeared then took the focus, with recent projects already ticked; focus now stays on **Do not import projects**, so Enter goes on without importing anything.
