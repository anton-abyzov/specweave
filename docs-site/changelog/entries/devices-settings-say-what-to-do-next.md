---
title: Devices settings say what to do next
date: '2026-11-29'
version: 1.0.471
kind: improved
tags:
  - integrations
  - mobile
platforms:
  - mac
  - windows
  - linux
summary: >-
  iOS and Android each show Ready or one clear step with a single action, in
  place of raw tool output.
status: approved
source:
  pr: 1052
  commit: dabdfb68a07a
  hash: 7f402126cc88
approvedAt: '2026-12-09'
---
**Settings > Integrations > Devices** now says what to do next for each platform. In place of raw tool output such as "Android SDK was not found…", iOS and Android each show **Ready** or one step: a title, one sentence, the menu path where there is one, and one action, such as **Open App Store**, **Open Xcode**, **Get Android Studio**, **Open Android Studio**, **Copy command** or **Choose SDK folder**. The action runs on the machine being set up; from another machine the button names it ("Open Xcode on Workstation"). Where that machine has no desktop to open a window on, or your sign-in may not start things there, the step reads **Do this on Workstation** with **Copy link**. **Choose SDK folder** browses that machine's folders and saves the choice in SpecWithCode for that machine; no shell profile is edited. **Check again** always runs a fresh check, and what the tools printed is under **Details**. iOS is called ready only once Xcode's `simctl` answered. With Device hub off the steps are replaced by "Turn on Device hub to set up simulators.", and **Agent device access** says "Turn on Device hub first", or "Turning this on installs its tools" where it used to say "Not installed". The setup wizard shows the same steps. A remote device host never changes the machine's own steps.
