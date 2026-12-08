---
# Playbook post template (files starting with "_" are not built).
# Pattern: a long, practical post that gives the reader something runnable today,
# usually a skill on verified-skill.com, then links the changelog entries it relates to.
title: "Verb-first title that names the pattern (50-60 characters)"
description: "What the reader will be able to do after reading, in one sentence (under 160 characters)."
authors:
  - name: Anton Abyzov
    url: https://github.com/anton-abyzov
date: 2026-12-15
tags: [playbooks]
# image: /img/blog/<slug>-card.png   # 1200x630, the title on a plain panel; no fake UI
# draft: true
---

One paragraph: the problem, who hits it, and the evidence (a number, a log line, a run).

<!-- truncate -->

## The pattern

What works, in steps. Name the reason each step exists. Use real output only: commands that were run, with their real results.

## Try it: the skill

```bash
npx vskill@latest install <owner>/<repo>/<skill>
```

What the skill checks or does, in three bullets, and how to run it (`/<skill> <command>`).

## Evidence

Before and after on a real project: what changed, measured. Link the run, the pull request or the report.

## When not to use it

The cases where the pattern costs more than it saves.

## Related

- Changelog entries this builds on: [title](/code/changelog/<slug>/)
- Docs: [page](/docs/...)
