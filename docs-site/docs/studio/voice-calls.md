---
title: "Voice calls with a Persi coordinator"
sidebar_label: Voice calls
description: "Call a project's coordinator from the composer: you speak, it answers aloud, and you can interrupt. Speech recognition and the default voice run on your own computer, a Mac or a Linux machine; an ElevenLabs voice with your own key is optional."
---

# Voice calls

You can talk to a project's coordinator instead of typing. A phone button beside **Attach** in the coordinator's composer starts a call: you speak, the coordinator's answer is read back, and you can talk over it to interrupt. Voice calls work in the Mac and Linux apps, not in the Windows app.

You can also dictate into the message box. It uses the same permission as calls.

## During a call

Four dots show what is happening: listening, transcribing, thinking and speaking. The call bar has **Mute**, **Stop** and **Hang up**.

## Speech stays on your computer

On a Mac, a small helper uses Apple's on-device speech recognition and the best voice installed. On Linux, Persi uses free speech files that it downloads once, and replies are in English. No audio is uploaded and no speech subscription is needed. The usual model usage for the coordinator's turns still applies.

The first call asks for these, once each:

1. **Allow voice?** in the app. **Settings > Persi > Voice calls with the coordinator** turns calls and dictation off again.
2. On a Mac, the macOS microphone prompt.
3. A per-window gate: the microphone is granted only while that window has a call running.

## Choose a voice

Open **Voice settings**, the audio-wave icon beside the call button, while no call is running.

- On a Mac, choose **Automatic** or any installed voice. On both systems, choose a pace: **Relaxed**, **Natural** or **Brisk**.
- **Preview free voice** plays a sample without opening the microphone.
- Better system voices can be downloaded in macOS under **Accessibility > Read & Speak** (Spoken Content on earlier macOS). On a Mac, the app never downloads voices or changes system settings by itself.

## Optional: an ElevenLabs voice with your own key

Choose **ElevenLabs · Your own key**, enter your ElevenLabs API key, pick a **Reply voice** and save. **Custom voice** takes a voice ID. Reply text then goes to ElevenLabs and is billed to that key's account; your microphone audio is still transcribed on your computer.

The key is saved on that machine in a file only your user account can read. It is never shown again and never synced. Remove the key to go back to the free on-device voice.

## Optional: live voice with OpenAI

**Settings > Persi > Live voice with OpenAI** is a separate voice for talking with Persi. It uses your own OpenAI key and sends audio to OpenAI, which bills your API account. It stops at a monthly spending limit, which the setting shows.

Reference: [Voice calls](https://github.com/anton-abyzov/persi/blob/main/docs/voice-calls.md) in the Persi repository.
