---
title: Results only opens on your latest visible messages
date: '2026-12-20'
version: 1.3.20
kind: fix
tags:
  - threads
  - mobile
platforms:
  - mac
  - windows
  - linux
  - ios
  - android
summary: >-
  In Results only, coordinator chats now open on their latest visible messages
  instead of a blank view, and Load earlier messages keeps fetching until it
  adds messages you can see.
status: approved
source:
  pr: 1940
  commit: 9f0203aef7f5
  hash: 4d17563ea6e7
approvedAt: '2026-12-21'
---
**Results only opens on your latest visible messages.** In **Results only**, a coordinator now opens on its latest visible messages, even when many hidden steps follow them. Before, it could open blank, and **Load earlier messages** could fetch page after page and show nothing new. Each load in a coordinator or worker thread now keeps fetching, up to a limit, until it adds messages you can see, reaches the start or hits an error, and the view stays where you were reading. Routine task reports and "The request was cancelled by the client" notices stay out of the conversation, and iPhone and Android also load earlier history by visible messages.
