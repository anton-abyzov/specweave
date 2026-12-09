---
title: The shared Google client now asks for less
date: '2026-12-07'
version: 1.1.59
kind: improved
tags:
  - google
  - security
platforms:
  - mac
  - windows
  - linux
summary: >-
  It asks only for calendar read, chosen Drive files and mail you approve. Gmail
  read and Drive search now need your own OAuth client.
status: approved
source:
  pr: 1359
  commit: 3fbf10600a25
  hash: 99e829bf7606
approvedAt: '2026-12-09'
---
**Google: the built-in client now asks for less, so Google can verify it without a paid security audit.** Connecting with SpecWithCode's shared Google client now asks only to read your calendar (`calendar.readonly`), read the Drive files you choose (`drive.file`) and send mail you approve (`gmail.send`). **If you connected Google with the shared client, agents lose Gmail read and Drive search when you update, until you set up your own OAuth client. Calendar and sending mail you approve keep working.** Settings > Google account > **Use your own OAuth client** now walks you through it: open Google Cloud's Personal mode, enable the Gmail, Calendar and Drive APIs, create a Desktop app client with **Use this client for an AI-powered agent** ticked, and upload its JSON file (or paste the ID and secret). Your own client keeps the full set: Gmail read, all of Drive and drafts saved in Gmail. On the shared client, **Choose Drive files** opens Google Picker to hand agents the files they may read, and agents write new mail with `studio_google_gmail_compose`: the draft stays in SpecWithCode and Gmail sends it only after you click **Send** on the reply card. See docs/studio/google-account.md.
