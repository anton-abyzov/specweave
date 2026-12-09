---
title: Folder copies show elapsed time and time left
date: '2026-11-13'
version: 1.0.285
kind: improved
tags:
  - machines
platforms:
  - mac
  - windows
  - linux
summary: >-
  Copying a folder to another machine now shows how long it has run and, after
  10 seconds, about how long is left.
status: approved
source:
  pr: 339
  commit: 74c162a45a23
  hash: 0f5d59dfabe8
approvedAt: '2026-12-09'
---
A folder copy to another machine now shows how long it takes. While it runs, through checking and Apply too, the progress line says how long the copy has run, and while files move, after the first 10 seconds, about how long is left at the pace so far (files already on that machine do not count toward the pace), for example "1 min 00 s elapsed · about 3 min 00 s left". When the copy is done, the finished screen says "Copied in 7 min 05 s", timed from the moment you approved the copy to the end of Apply. Both machines need this release; a copy run by an older version shows no times.
