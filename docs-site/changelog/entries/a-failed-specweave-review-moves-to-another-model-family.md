---
title: A failed SpecWeave review moves to another model family
date: '2026-12-19'
version: 1.3.17
kind: improved
tags:
  - reviews
  - models
platforms:
  - mac
  - windows
  - linux
summary: >-
  Persi now installs SpecWeave 3.2.11. When a reviewer fails or times out, its
  review step tries another eligible model family instead of stopping at the
  first failure.
status: approved
source:
  pr: 1925
  commit: eacb210ddefd
  hash: 0be79cb32004
approvedAt: '2026-12-20'
---
**A failed SpecWeave review moves to another model family.** Persi now installs SpecWeave 3.2.11. When a reviewer fails or times out, its review step tries another eligible model family instead of stopping at the first failure. If no eligible reviewer is left, it stops and says why.
