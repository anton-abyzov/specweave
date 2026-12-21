---
title: Results only hides routine steps in coordinator chats on your phone
date: '2026-12-20'
version: 1.3.20
kind: improved
tags:
  - mobile
  - threads
  - assistant
platforms:
  - ios
  - android
summary: >-
  With Show set to Results only, project and personal coordinator chats on
  iPhone and Android hide file edits, tool calls, task lists and waiting
  workers. Messages, replies, questions, approvals and errors stay.
status: approved
source:
  pr: 1940
  commit: 9f0203aef7f5
  hash: 5a5666f2f44b
approvedAt: '2026-12-21'
---
**Results only hides routine steps in coordinator chats on your phone.** On iPhone and Android, with **Show** set to **Results only**, project and personal coordinator chats now hide file edits, tool calls, task lists and waiting worker rows. You still see your messages, replies, questions, approval requests and errors, including a worker that failed. Hidden rows no longer count toward the rows on screen, so more of the conversation shows before you need to load earlier messages. Other threads filter as before, and **Everything** still shows every step.
