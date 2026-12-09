---
title: 'Ask for a plan anywhere, even without SpecWeave'
date: '2026-11-18'
version: 1.0.367
kind: improved
tags:
  - assistant
  - planning
platforms:
  - mac
  - windows
  - linux
summary: >-
  In a project without SpecWeave, a card offers to set it up in one press, then
  the coordinator plans the work on the Board.
status: approved
source:
  pr: null
  commit: 55382a51c0e4
  hash: 59b692b401de
approvedAt: '2026-12-09'
---
Asking for a plan in a project without SpecWeave now gets you a plan instead of a dead end. The coordinator no longer starts a worker that writes a plan the Board cannot show: a card appears under the conversation, **Set up SpecWeave to plan this**, with what setup adds and two buttons. **Set up SpecWeave** sets it up in one press and the coordinator then starts the work, so its plan shows as a card on the Board without reloading; in a folder that is not a Git repository the card says so first and the button reads **Set up Git and SpecWeave**, which starts Git with an empty first commit and commits none of your files. **Plan without it** is remembered for the project on every device, and the coordinator plans in its reply instead. A failed setup is remembered and shown with its reason and **Retry**, and a machine without Node.js gets **Install Node.js**. The Board tab of a project without SpecWeave explains what it adds next to an example board, with **Set up SpecWeave** and **Not now**; plans written before setup are counted and named with **Finish setup**, and a thread working on one is marked **Not on the board yet**. A board with no plans reads **No work planned yet.** with **Plan the first piece of work**. Agents get a `request_specweave_setup` tool, and a launch with increment `"new"` in such a project returns `needs: "specweave"` instead of starting anything. The card also shows under the coordinator on a project's page, where it was missing, and appears without a reload when the coordinator runs on Codex or an ACP agent. See docs/user/plans-and-board.md.
