# /code capture provenance

All hero and workflow screenshots on /code, and `docs-site/static/video/code-run-20261015.mp4`, come from one real session of the released Persi 1.0.21 server (`apps/server/dist/bin.mjs` from the shipped `SpecWithCode.app`), recorded on 15 October 2026 between 8:32 and 8:40 AM EDT. Its web client was driven by headless Chromium (Playwright, 2x device scale, dark scheme); nothing was mocked or edited apart from cropping, scaling and WebP or H.264 encoding.

The demo project is a fresh Git repository at `/Users/Shared/specwithcode-demo/tip-calculator` with a fresh data folder and browser profile, so no personal projects, threads or accounts appear. The host label shows "MacBook Pro" because a `scutil` shim returned that name instead of the real computer name. Provider sign-in, usage and quota screens were not captured.

The run: the coordinator (Claude Code, Opus 5.5, Supervised mode) started a Codex worker (GPT-6.1-Sol) to write `tip.py` and a Claude Code worker (Opus 5.5) to add a README Usage section. Codex asked for one command approval, which was approved; `python3 tip.py 50 18` printed `Tip: $9.00` and `Total: $59.00`. The coordinator reported that the README example was unverified, so a follow-up asked the README worker to run the script and use its exact output. Nothing was committed.

- `code-hero-20261015.webp`: coordinator after the follow-up, with the Codex worker thread open (sidebar cropped out).
- `flow-composer-20261015.webp`: composer with model, effort and approval controls.
- `flow-dispatch-20261015.webp`: coordinator starting both workers; Codex shows "Approval requested".
- `flow-worker-codex-20261015.webp`: Codex worker thread with the coordinator brief and the command approval.
- `flow-worker-claude-20261015.webp`: Claude Code worker report after the follow-up.
- `flow-coord-report-20261015.webp`: coordinator summary after the follow-up.
- `code-run-20261015.mp4`: frames captured every few seconds across both turns; frames with no visible change were dropped, the rest are shown 0.35 s each (about 23 s in total, silent).

`flow-usage-limits.webp` comes from the 10 October 2026 `studio-tutorial.mp4` recording, and `native-controls-20261008.png` and `provider-status-20261008.png` were captured on 8 October 2026. The landing page's animated coordinator diagram and the subscription chart are labelled illustrations.

- `code-hero-worker-20261015.webp` (added 18 October 2026): the right pane of `code-hero-20261015.webp`, cropped to the Codex worker thread's final report and its 2 changed files. Same capture, cropped only.

## Full-window capture, December 11, 2026

`code-window-20261211-light.webp` and `code-window-20261211-dark.webp` (home page hero and its crops, the Persi docs page and the pricing page) replace the 27 October 2026 capture, which showed the old app icon and name. They come from the released Persi 1.1.75 server (`studio-1.1.75-d2af5e1d2d4f.tar.gz` from the v1.1.75 GitHub release, SHA-256 `90f110483fc198b0f00a47fa6254ae09fc825619dd1ae1e93184fb4e88b4cd2b`, matched against the release's `SHA256SUMS`), recorded on December 11, 2026 at 12:44 AM EST. The server ran on its own port with a fresh data folder and browser profile, never the installed app's data. Its web client ran in headless Chromium (Playwright, 1600x1000 viewport, 2x scale); the PNGs were scaled to 2400x1500 with Lanczos and encoded as WebP at quality 82. Light and dark come from the same page state, taken about a second apart by switching the emulated color scheme, so the coordinator's "Starting a worker" timer reads 22s in light and 23s in dark. Nothing else was edited.

The demo project is a fresh Git repository, `trip-budget`, holding only a README and a four-row `expenses.csv`. The computer shows as "Demo Mac" through a `scutil` shim and a `hostname` override. A Claude Code coordinator (Opus 5.5, Auto mode) ran several rounds with Codex (GPT-6.2-Sol, and GPT-6.2-Astra for one worker) and Claude Code (Opus 5.5) workers: Codex wrote `split.py`, Claude Code wrote tests and a README, Codex added `--json`, Claude Code added a GitHub Actions workflow, and Codex workers verified each round. The capture is from the last round: "Verify split.py round 3" (Codex, GPT-6.2-Sol) and "Minimal transfers in split.py" (Codex, GPT-6.2-Astra) are running, and eight finished threads are listed. Nothing was committed or pushed.

Two details of the frame. A provider update toast ("Update Available: Codex") was closed with its own close button before the capture. The account button at the bottom left reads "Demo Mac" because the page was captured about 4 seconds after it loaded, while Persi Connect sign-in was still loading; this local build cannot load sign-in, so after 15 seconds the same button reads "Sign-in did not load". No account was signed in.

Crops in `src/components/home/HomeHero.tsx` and `FamilyCards.tsx` were re-derived on this image: the coordinator and Threads pane (`MAIN`), the "split.py --people option, Done" worker card (`TESTS`), the Working 2 group (`THREADS`) and the Working group with the start of the Idle list (Family card).

## Full-window capture, 27 October 2026

`code-window-20261027-light.webp` and `code-window-20261027-dark.webp` (home page hero and the Persi docs page) come from the released Persi 1.0.103 server (`studio-1.0.103-3e761f3f1e30.tar.gz`, checksum matched against the release's `SHA256SUMS`), recorded on 27 October 2026 around 9:58 AM EDT. Its web client ran in headless Chromium (Playwright, 1600x1000 viewport, 2x scale) with a fresh data folder and browser profile, then the PNGs were scaled to 2400x1500 and encoded as WebP. The light and dark captures were taken under a second apart by switching the emulated color scheme; nothing else was edited.

The demo project is a fresh Git repository, `trip-budget`, holding only a README and a four-row `expenses.csv`. The computer shows as "Demo Mac" through a `scutil` shim and a `hostname` override. A Claude Code coordinator (Opus 5.5, Auto mode) ran three rounds: Codex wrote `split.py`, Claude Code wrote 23 pytest cases and a README Usage section, and Codex workers verified each round; then Codex added `--json` and Claude Code added a GitHub Actions workflow. The capture is from the third round, with "split.py --people option" (Codex) and "README docs for --json and --people" (Claude Code) running and seven finished threads listed. Nothing was committed or pushed.

## How it works explainer captures, 8 November 2026

The eight `howitworks-*-light.webp` and `howitworks-*-dark.webp` files for the /code/download explainer come from the released Persi 1.0.216 server (`studio-1.0.216-b80cce8f253b.tar.gz` from the v1.0.216 GitHub release, SHA-256 `700eb4ff4eb29be6b90d821786d7d35a6068389ad41daeab5df06eb111f50fc3`, matched against the release's `SHA256SUMS`), recorded on 8 November 2026 between 4:04 and 4:25 PM EST. Its web client ran in headless Chromium (Playwright, 1440x900 viewport, 2x device scale). Each image is an element screenshot or a tight clip of a full-page capture at native 2x pixels, cropped only and encoded as WebP at quality 88. Light and dark were taken from the same page state by switching the emulated color scheme.

The server ran with a fresh data folder and browser profile under `/tmp/specwithcode-demo`, on a fresh Git repository, `price-tool`, holding only a README and a 15-line `price.py` that prints `Total: $59.97` for `python3 price.py 19.99 3`. The computer shows as "Demo Mac" through a `scutil` shim (also put on the login-shell PATH) and an `os.hostname` override. The coordinator was Claude Code (Opus 5.5, Medium effort, Auto mode); the workers were Codex (GPT-6-Luna) on `price.py` and Claude Code (Opus 5.5) on `README.md`.

The run had three coordinator turns. The first request (the composer text shown, sent with the text accidentally typed twice by the capture script) started both workers; the coordinator then asked whether the default output should stay `Total: $59.97`, and the answer was yes. The third turn had both workers re-run their checks at the same time: Codex added a `--currency` help line and ran `python3 price.py 19.99 3` (`Total: $59.97`), `python3 price.py 19.99 3 --currency EUR` (`Total: 59.97 EUR`) and `--help`; the README worker re-ran every README example. No command approvals were needed in Auto mode. Nothing was committed or pushed.

- `howitworks-1-composer-*.webp` (1430x392): the request typed into the project composer, with the Claude Code, Opus 5.5, Medium effort and Auto chips. Retyped cleanly after the run for this capture and not sent.
- `howitworks-2-dispatch-*.webp` (1406x694): the coordinator's first reply starting the Codex worker on `price.py` and the Claude Code worker on `README.md`, with both worker cards (shown Done, as captured after the run; the wide layout crops above them).
- `howitworks-3-parallel-workers-*.webp` (918x560): the Threads panel during the third turn, "Working 2" with the Claude Code (Opus 5.5) and Codex (GPT-6-Luna) workers running at once.
- `howitworks-4-worker-report-*.webp` (880x768): the Codex worker's final report, with each command and its output, the report sent to the coordinator and the 2 changed files.
