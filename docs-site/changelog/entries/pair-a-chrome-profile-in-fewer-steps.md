---
title: Pair a Chrome profile in fewer steps
date: '2026-11-18'
version: 1.0.366
kind: improved
tags:
  - browser
platforms:
  - mac
  - windows
  - linux
summary: >-
  Pick the profile by name, Add to Chrome opens the Web Store in that profile,
  and Copy code copies the pairing code without showing it.
status: approved
source:
  pr: null
  commit: b5629f6981be
  hash: 2d3aac298dbb
approvedAt: '2026-12-09'
---
Pairing a Chrome profile is shorter, in first-run setup and in Settings > Chrome, which now show the same steps. In the desktop app you pick the Chrome profile by name and **Add to Chrome** opens the Chrome Web Store in that profile, not in whichever browser is the default. **Copy code** copies the pairing code in one press without showing it (**Show** reveals it), and the desktop app clears it from the clipboard once the profile pairs, or after two minutes. The row turns **Paired** within 3 seconds and offers **Pair another profile**; pairing a second profile never disconnects the first. The row and Settings now say why a paired profile is the safer choice: agents use only the profiles you pair, in a blue tab group, and never read Chrome's files on disk. It also says when Chrome is not installed, the extension is older than the app expects or is not from the Chrome Web Store, or a profile still needs a name. New page: `docs/user/chrome.md`.
