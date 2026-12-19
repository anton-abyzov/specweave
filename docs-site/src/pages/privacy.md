---
title: Privacy Policy
description: How SpecWeave, Persi and spec-weave.com handle your information, including data read from your Google account.
---

# Privacy Policy

Effective December 19, 2026.

This policy covers the SpecWeave command-line tool, the Persi desktop app and service, the Persi iPhone and Android apps, and the websites spec-weave.com and persi.dev. They are made by Anton Abyzov ("we"). Questions go to [anton.abyzov@gmail.com](mailto:anton.abyzov@gmail.com).

## Where your data lives

SpecWeave and Persi run on machines you own. Your projects, specs, prompts, agent conversations and settings stay on those machines. We do not run a server that receives them, and we do not see them. The optional hosted Persi Connect service helps your devices find and open your computers, as described below.

When you use a coding agent or AI provider, such as Claude Code, Codex or another tool you configure, Persi sends your prompts, files and related content to that provider at your direction, under your own account with that provider. Each provider handles that data under its own terms and privacy policy.

Persi sends no product usage data to us. Usage events are off by default and go only to an analytics project that whoever runs the Persi service sets up and chooses.

## Google account data

Persi can connect a Google account so that agents in your projects can work with your Google Calendar, Google Drive and Gmail. Connecting is optional.

**What Persi asks for.** With Persi's built-in Google sign-in, Persi asks for your email address (`openid`, `email`) and only the services you choose:

- Google Calendar, read-only (`calendar.readonly`). Persi cannot create, change or delete events.
- Google Drive files you choose (`drive.file`). Persi can open only the files you pick in Google's file picker, and cannot see the rest of your Drive.
- Sending email you approve (`gmail.send`). An agent can write a message, which Persi keeps on your machine. Gmail sends it only after you click **Send** on that exact message in Persi. Persi cannot read your mailbox with the built-in sign-in, and never sends a message you did not approve.

**Your own Google client.** If you want agents to read your Gmail or search all of your Drive, you can create your own OAuth client in your Google Cloud account and add it in Persi under Settings > Google account > Use your own OAuth client. With your own client, Persi can also ask for read-only Gmail (`gmail.readonly`), read-only Drive (`drive.readonly`) and saving drafts in Gmail (`gmail.compose`). That client belongs to you and runs under your Google Cloud account; the rest of this section applies to it the same way.

**How Persi uses it.** The Persi service on your machine uses your Calendar, Drive or Gmail only when an agent in a project where you turned that service on asks for it, as part of a task you gave that agent. The result goes to the coding agent and AI provider you configured for that project, only to carry out that task. Your email address is shown in Persi's settings and is available to agents in your projects, so they can tell which account is connected.

**Where it is stored.** Google's sign-in (refresh) token is saved in a file in Persi's data folder on the machine running the Persi service, readable only by your user account. Short-lived access tokens are kept in memory only. Messages, events and files are fetched when an agent needs them; Persi keeps no separate copy and sends nothing to a server we run. A message an agent writes for you to send is kept in Persi's data folder on that machine for up to two days, or until it is sent.

**How long it is kept.** Google data an agent reads becomes part of that conversation. It stays in Persi's thread history on your machine until you delete the thread, and with your AI provider under its terms. Disconnecting deletes the stored token and email; deleting a thread removes data already read from your machine.

**Who receives it.** We never receive your Google data, so no one at SpecWeave reads it. It is not sold, not used for advertising, not used to build user profiles, and not used to develop, improve or train AI or machine-learning models. Persi sends it to your AI provider only to carry out your task and never for model training; check your provider's settings to make sure your content is not used for training.

**Removing access.** Disconnect in Persi under Settings > Google account. Persi asks Google to revoke its access and deletes the stored token and email from your machine, even if Google can't be reached. Remove also deletes a saved OAuth client and the project settings. If you disconnected while offline, also remove Persi at [myaccount.google.com/permissions](https://myaccount.google.com/permissions).

Persi's use and transfer to any other app of information received from Google APIs will adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.

## Terms

Use of SpecWeave, Persi and this website is covered by the [Terms of Service](/terms/).

## Persi Browser extension

The Persi Browser extension for Chrome has its own policy: [Persi Browser privacy policy](/specwithcode/chrome-extension-privacy/).

## Persi for iPhone

The Persi iPhone app reaches your computers through Persi Connect or direct pairing.

**Persi Connect (optional).** Clerk handles sign-in and stores your email address, your name and the sign-in method you chose. The app asks the Persi relay for the computers linked to your account, their status and a one-time credential when you open one. Your computer handles messages, replies and files through its own connection. See [how to delete your Connect account](/delete-account).

**Direct pairing.** You pair with a link or QR code from your computer. This route requires no Connect account and uses the addresses in the pairing link or reported by that computer.

The iPhone app has no analytics, advertising or tracking. If you turn on sharing with app developers in your iPhone's analytics settings, Apple may share crash reports with us.

The app sends your messages only to your own computers, and replies come back only from them. Persi on the computer passes your messages to the coding agent or AI provider you set up there, as described above. On a local network the connection can be unencrypted HTTP; on a network you don't trust, pair using a secure (HTTPS) address instead.

On the phone, the app keeps the list of computers you paired: each computer's name and ID, its addresses, whether it is turned on, and how far the app has synced. This list is a file in the app's storage and is included in your device backups. Access tokens, valid for 30 days, are kept in the iOS Keychain on this phone only; they are not synced to iCloud or moved to another device. The app also keeps your appearance setting and the device name you choose, and sends that name to a computer when you pair so the computer can show which phone it is. Messages, replies and drafts are not saved on the phone.

The camera is used only to scan the pairing QR code, and local network access only to reach your own computers.

Removing a computer in the app deletes its addresses and tokens from the phone, but does not tell the computer. To end the phone's access sooner, revoke it in Persi on that computer, under Settings > Machines > Authorized clients. Otherwise access ends after 30 days.

## Persi for Android

The Persi Android app controls Persi on computers you own. It reaches them in one of two ways.

**Persi Connect (optional).** You sign in with a Persi account. Sign-in is handled by Clerk, our authentication provider, which stores your email address, your name and the sign-in method you chose (for example Google or GitHub). The app then asks the Persi relay (relay.spec-weave.com) for the computers linked to your account and for a one-time credential to open one of them. After that, the app talks to your computer directly through that computer's own tunnel address. The relay does not carry your messages, replies or files. See [how to delete your Connect account](/delete-account).

**Direct pairing.** You pair with a link or QR code from Persi on your computer. No account is needed, and nothing goes through our relay.

Either way, the app sends your messages only to your own computers, and replies come back only from them. Persi on the computer passes your messages to the coding agent or AI provider you set up there, as described above. The app keeps the list of computers you can reach, its sign-in tokens and your settings in its private storage on the phone. It has no analytics, no advertising and no tracking. The camera is used only to scan a pairing QR code. Notifications about your agents are created on the phone from what your computers report.

## Persi website

On persi.dev we count page views, demo video plays and completions, and clicks on download, store, extension, contact and related project links. These counts measure actions, not completed installs. Each event includes a page category, language and a broad source such as search or newsletter. The site maps the referring domain or `utm_source` to a fixed list in memory. It sends no raw address, search text, email or visitor identifier in the event. It sets no analytics cookies and uses no browser storage for analytics.

The site sends these events to persi.dev unless Do Not Track or Global Privacy Control is on. Our host Vercel processes requests and stores event counts as individual log entries. Standard hosting logs may include request information such as IP addresses.

## SpecWeave website

spec-weave.com is a static site served by GitHub Pages. GitHub may log standard request data such as IP addresses to operate and secure its service; see the [GitHub Privacy Statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement). The site sets no advertising cookies. Pages that offer the Persi download also ask GitHub (api.github.com) which release is the newest, at most once every five minutes, so the buttons lead to it; the answer is kept in your browser's session storage for that tab and holds nothing about you.

Cloudflare Web Analytics counts page views and page load times without cookies or local storage. When you click a download link, an app store link, the Chrome extension link, the Star on GitHub link or a feedback link on the site, your browser also sends one anonymous event to relay.spec-weave.com: the kind of link, the platform and file type (for example `arm64.dmg`), where on the page the link sits, and the page path. If you arrived through a link that carries a campaign tag (the `utm_source` value in the address, for example `anymodel`), the browser sends one event saying so when the page opens, and the tag rides along with those link events until you reload the page or close the tab; it is only held in the page's memory and never written to your browser's storage. The relay adds the country Cloudflare reports for the request; the event record holds no IP address. Cloudflare, which runs the relay, may log standard request data such as IP addresses to operate and secure its service. No cookie or identifier is set, and nothing is sent when your browser's Do Not Track setting is on.

## Children

SpecWeave and Persi are developer tools and are not directed at children under 13.

## Changes

If this policy changes, the new version is published on this page with a new effective date.

## Contact

Anton Abyzov, [anton.abyzov@gmail.com](mailto:anton.abyzov@gmail.com). For help with the apps, see [Support](/support).
