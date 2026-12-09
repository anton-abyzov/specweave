---
title: Optional Full Disk Access for agents on a Mac
date: '2026-11-18'
version: 1.0.350
kind: new
tags:
  - security
  - machines
platforms:
  - mac
summary: >-
  Turn it on to let agents read browser profiles, Mail, Notes and Photos. Persi
  says plainly that every agent on that Mac gets it.
status: approved
source:
  pr: null
  commit: 30ba02865c5a
  hash: 68c9f44ea774
approvedAt: '2026-12-09'
---
Agents on a Mac can now be given **Full Disk Access**, the macOS switch that lets them read Chrome and Safari profiles, Mail, Messages, Notes, the Photos library and other apps' data, and SpecWithCode says plainly what that means: every agent on that Mac, in every project and with every provider, gets it until you turn it off in System Settings. It stays off until you turn it on. Each Mac's readiness checklist in Settings > Machines has a **Privacy access** row that shows whether agents there have it, explains what it allows and opens System Settings on this Mac. When an agent is refused one of these files, it asks with a card (**Not now** or **Open System Settings**) instead of telling you to dig through System Settings, and the card closes by itself once access is on. First-run setup mentions it as a closed, optional item in the Access step. macOS asks about the program that runs the agents: SpecWithCode when the app runs its own service, otherwise the service's own executable (for example a `node` binary run by launchd), and the row, card and drag panel name the exact item. Before, agents told you to allow SpecWithCode, which does nothing for a service launchd runs. The drag panel beside System Settings now also offers that executable, shows its name, closes once agents have access, and on Automation (which has nothing to drag) says which switch to turn on. Windows and Linux need none of this and show nothing. See docs/user/full-disk-access.md.
