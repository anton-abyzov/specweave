---
title: 'Move a thread between Chats and a project, both ways'
date: '2026-12-27'
version: 1.3.42
kind: fix
tags:
  - threads
  - projects
platforms:
  - mac
  - windows
  - linux
summary: >-
  Move to project now takes a chat out of Chats, and a project thread's new Move
  to Chats option makes it a chat again with its conversation and folder.
status: approved
source:
  pr: 2108
  commit: 12c74b5be37f
  hash: 709f90330c30
approvedAt: '2026-12-28'
---
**Move a thread between Chats and a project, both ways.** **Move to project…** on a chat now takes it out of Chats and lists it with the project's threads. Before, a chat you had started stayed in Chats for good, even after it joined a project. Tick **Also keep it in Chats** to see it in both places. A project thread's menu has the way back: **Move to Chats…** makes it a chat without a project, with its conversation, folder and subagents. From then on it no longer gets the project's goal, instructions or memory, and it can return to that project as the same thread. A thread that is still working, or that an active routine posts to, stays where it is and Persi says why. For threads you moved earlier, **Show only in the project** takes them out of Chats. [Move between Chats and a project](https://github.com/anton-abyzov/persi/blob/main/docs/user/thread-sidebar.md#move-between-chats-and-a-project).
