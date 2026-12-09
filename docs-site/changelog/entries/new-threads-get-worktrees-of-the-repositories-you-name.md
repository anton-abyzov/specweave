---
title: New threads get worktrees of the repositories you name
date: '2026-11-13'
version: 1.0.286
kind: improved
tags:
  - threads
  - repositories
platforms:
  - mac
  - windows
  - linux
summary: >-
  With Use worktrees on, naming a repository's path in your message starts the
  thread with a worktree of it.
status: approved
source:
  pr: 340
  commit: ed88e2c04cee
  hash: 939a57e8853e
approvedAt: '2026-12-09'
---
With **Use worktrees** on in a folder that holds several repositories, a new thread now starts with a worktree of each repository its message names by path, so "Fix repositories/acme/cli/src/install.ts" starts with a worktree of cli instead of an empty folder. A file path or a repository path counts, also an absolute path from another computer, and so does a repository's name in backticks; a product name in a sentence never does, and a message that lists more than four repositories starts with none. With **Agent decides** picked, the message box shows what the thread will start with as you type ("Repositories: Agent decides · cli"), and the thread's first message says why. Nothing needs registering: every repository in the project folder is found on its own, and the agent still adds any other one it changes. A SpecWeave increment's task files now count toward the repository that holds them in any folder layout, not only `repositories/<owner>/<name>`. Agents also read one repository list for the project, with whether Use worktrees is on and what a new thread gets, without the old saved entries the folder already covers.
