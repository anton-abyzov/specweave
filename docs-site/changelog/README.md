# Persi changelog

The changelog for Persi (formerly SpecWithCode) lives at `/code/changelog/` on spec-weave.com, with an RSS feed at `/code/changelog/rss.xml`. Each file in `entries/` is one entry. Only `status: approved` entries are built.

## Launch gate: the pages are unlisted

Until Anton approves the public launch on a decision card, after the final Orbit mark is chosen:

- every page carries `noindex`;
- the pages stay out of the sitemap, the local search index and the navigation;
- `scripts/verify-seo.mjs` fails the build if any of that changes.

To launch, do all of the following in one pull request:

- remove the `ignorePatterns` and `ignoreFiles` lines marked "Persi changelog" in `docusaurus.config.ts`;
- set `ROBOTS` in `src/components/Changelog/types.ts` to `index, follow`;
- add a navigation link;
- flip the unlisted checks in `verify-seo.mjs`.

## Entry format

```yaml
---
title: Swap a model on every track and machine in one step  # 70 characters max
date: '2026-11-30'        # date of the first Latest release that contains it
version: 1.1.2            # that release
kind: new                 # new | improved | fix | rollup
tags: [models, settings]  # 1 to 5, lowercase-hyphenated; the first is the breadcrumb
platforms: [mac, windows, linux]   # mac windows linux ios android watch web
summary: One or two sentences, 35 words max, that say what you can do now.
status: draft             # draft | approved | dropped
source: {pr: 1061, commit: 83e5a15f6abc, hash: <12-character bullet hash>}
image: {src: /img/changelog/<name>.png, alt: ...}       # optional
docs: [{label: Models, href: https://...}]              # optional
x: {url: https://x.com/<handle>/status/<id>, text: ..., author: ..., date: 'YYYY-MM-DD'}  # optional
---
Body: paragraphs, "## " headings, "- " lists, **bold**, `code`, [links](https://...).
```

The build fails with the file name and the reason for any bad field. The body renderer escapes everything, so an entry cannot add HTML.

## Daily workflow

1. **Draft.**

   ```sh
   node scripts/changelog/draft-entries.mjs --repo <specwithcode checkout> --fetch
   ```

   This writes one draft per `CHANGELOG.md` Unreleased bullet whose commit is in a promoted (Latest) release, and skips bullets already captured, including dropped ones. Without `--since`, only releases from the newest captured entry's date onward count. Pass `--since YYYY-MM-DD` to backfill older bullets. Releases are read in full with `gh api --paginate`. `--check` writes nothing and exits 0 only when drafts are waiting. `--gaps` lists merges in the newest Latest release that added no bullet.

2. **Polish.** The routine's agent rewrites each draft's title (70 characters max) and summary (35 words max), fixes `kind`, `tags` and `platforms`, and may rename the file to match the title. It may trim the body, but only from the bullet's own facts. Claims must match the code.

3. **Approve.** One decision card a day lists the drafts. Only Anton's answer runs either of these:

   ```sh
   node scripts/changelog/review-entries.mjs approve <slug…>
   node scripts/changelog/review-entries.mjs approve --all-drafts
   node scripts/changelog/review-entries.mjs drop <slug…>
   ```

   `list` prints what is waiting.

4. **Publish.** The pull request merges into `develop` when CI is green, and the Pages workflow deploys it.

## Screenshots

`CHANGELOG_INCLUDE_DRAFTS=1` previews drafts locally. A build with `CI` set refuses it, and `verify-seo.mjs` fails if any built entry is not approved.

Screenshots go under `static/img/changelog/`. Capture them headless from the released app at 1440 px, as tight product crops on a tinted panel. Add none that show the old name or logo; until the renamed app ships, entries carry no image.

## X posts

- Post 1 or 2 headline entries a week, each drafted and approved by Anton on a card. Never post without that card.
- Set `x` on an entry only after its post is live. The entry renders it as a static card with a link, not X's widget script.
- Never embed on rollups or fixes. A real user's public post about a feature may be linked, unedited and never presented as an endorsement.

## Blog

For playbook posts, start from `blog/_playbook-template.md`.
