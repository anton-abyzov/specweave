---
title: The Status page shows Persi's own services
date: '2026-12-28'
version: 1.3.47
kind: new
tags:
  - machines
  - updates
platforms:
  - mac
  - windows
  - linux
summary: >-
  A new Persi services section shows the state of the Connect relay, sign-in and
  update feeds from status.persi.dev, and says so when that page cannot be read.
status: approved
source:
  pr: 2164
  commit: 6b67f9490337
  hash: e34259d045b8
approvedAt: '2026-12-28'
---
**The Status page shows Persi's own services.** A new **Persi services** section has the overall state, the Connect relay, sign-in and the update feeds, read from the public status page, with a link to [status.persi.dev](https://status.persi.dev/). When that page cannot be read or its data is out of date, the section says so and shows no state. Persi only downloads the public file: your machine names, project names and errors are not sent.
