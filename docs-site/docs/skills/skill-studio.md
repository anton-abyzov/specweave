---
title: Skill Studio
description: Develop, test and release AI agent skills in Skill Studio, vskill's local workspace. Write evals, compare a skill against a baseline, track history and publish.
sidebar_position: 4
---

# Skill Studio

**Skill Studio is vskill's local workspace for writing, testing and releasing skills.** You edit a skill, write test cases for it, run them with and without the skill, compare the results and publish a new version. It runs on your machine and opens in your browser.

Skill Studio is a separate app from [Persi](https://persi.dev/). Persi manages the skills your agents load under **Settings > Skills** and can open Skill Studio for you. See [Skill Studio and Persi](#skill-studio-and-persi) below and the [ecosystem architecture](/docs/overview/studio-architecture) for how the products fit together.

## Start Skill Studio

Run it in the folder that holds your skills. You need Node.js and, for the default provider, Claude Code signed in on the machine.

```bash
npx vskill@latest studio
```

Skill Studio prints its address and a token, then keeps running in that terminal:

```text
  Skill Studio: http://localhost:3112

  Studio token: ...
```

Open the address in your browser. Skill Studio does not open a browser by itself. The token authorizes calls to Skill Studio's local API, for example from a script with `curl`. It changes each time Skill Studio starts.

| Option | What it does |
| --- | --- |
| `--root <path>` | Scan this folder for skills instead of the current one |
| `--port <number>` | Use this port |
| `-f`, `--force` | Stop a vskill server already on the port and start fresh |
| `--status` | List the running Skill Studio copies (process, port, source, start time) and exit |
| `--replace` | Stop every running Skill Studio copy, then start fresh |

Without `--port`, the port comes from the folder path: each folder gets its own fixed port between 3077 and 3177, so the same project always opens at the same address. Skill Studio listens on `127.0.0.1` only, so other devices on your network cannot reach it.

If you use it often, install vskill once with `npm i -g vskill` and run `vskill studio`. Persi's **Release in Skill Studio** button needs this global install.

### The desktop app

Skill Studio is also a desktop app that runs the same workspace in its own window. Download it from the [Skill Studio page](https://verified-skill.com/studio). The desktop app and the vskill CLI have separate version numbers.

## Where Skill Studio looks for skills

Skill Studio lists the skills in the folder you started it in, your own user-level skills and the skills from installed plugins. Inside a project it finds a skill at any of these paths:

```text
<root>/<plugin>/skills/<skill>/SKILL.md
<root>/plugins/<plugin>/skills/<skill>/SKILL.md
<root>/skills/<skill>/SKILL.md
```

Each skill keeps its test data next to it:

```text
<skill>/
  SKILL.md
  evals/
    evals.json        test cases
    benchmark.json    the latest benchmark result
    history/          one file per past run
```

## Open a skill

Select a skill in the list. Its workspace has these tabs:

| Tab | What it is for |
| --- | --- |
| **Overview** | The skill's details and status |
| **Source** | Read `SKILL.md` and the skill's files |
| **Edit** | Change the skill (only for skills you can write to, not installed copies) |
| **Tests** | Write and run test cases |
| **Run** | **Benchmark**, **Activation** and **A/B** runs |
| **History** | **Timeline**, **Models** and **Versions** of past runs |

## Write evals

A test case is a prompt, the output you expect and a list of yes-or-no assertions a judge model checks. Write them in the **Tests** tab, or edit `evals/evals.json` directly:

```json
{
  "skill_name": "pr-review",
  "evals": [
    {
      "id": 1,
      "name": "flags-missing-tests",
      "prompt": "Review this pull request: it adds a parseDate helper in src/date.ts and no test file.",
      "expected_output": "A review that asks for tests for parseDate and cites src/date.ts.",
      "files": [],
      "assertions": [
        { "id": "1_1", "text": "The review asks for tests for parseDate", "type": "boolean" },
        { "id": "1_2", "text": "The review names the file src/date.ts", "type": "boolean" }
      ]
    }
  ]
}
```

Every case needs a number `id`, a `prompt`, an `expected_output` and at least one assertion. `name` defaults to `case-<id>`. Skill Studio also reads the shorter form with `"expectations": ["...", "..."]` in place of `assertions`.

To get a first draft from a model, run:

```bash
vskill eval init <plugin>/<skill>
```

It reads `SKILL.md` and writes `evals/evals.json`. Add `--force` to overwrite an existing file and `--type integration` or `--type all` for integration cases. Read the draft and fix it before you trust it.

Write cases that cover the normal task, the edge cases and the failures you have seen. Keep the expected outcomes about what a good answer does, not about the exact wording.

## Run a benchmark

Open **Run > Benchmark** and run all the cases, or run one case from **Tests**. Skill Studio sends each prompt to the model with the skill loaded, then asks the judge model to check each assertion. You get a pass or fail per assertion, the outputs, the time and the cost. The result is saved to `evals/benchmark.json` and added to the history.

From the terminal:

```bash
vskill eval run <plugin>/<skill>
```

Useful options: `--judge-model <provider/model>` judges with a different model than the one under test, `--concurrency <number>` limits parallel calls and `--no-cache` ignores cached judge results.

## Compare the skill with a baseline

A pass rate means little until you know what the model does without the skill.

- A **baseline** run uses the same cases with no skill loaded, only a plain assistant prompt.
- **A/B** (**Run > A/B**) runs each case with and without the skill and has a judge compare the two outputs blind, without knowing which is which. It scores each output for content and structure and picks a winner or a tie.

If the skill does not beat the baseline on your cases, it is not helping on that task yet. Revise it and run again.

To test the skill on several models, with and without it, use a sweep:

```bash
vskill eval sweep <plugin>/<skill> \
  --models "anthropic/claude-sonnet-4,openrouter/meta-llama/llama-3.1-70b" \
  --judge anthropic/claude-sonnet-4 --baseline --runs 3
```

## Check activation

An agent loads a skill only when the skill's description matches the request. **Run > Activation** sends sample requests and records whether the skill would be picked. Use it after you change the description.

## Read the history

Every run is saved under `evals/history/`. In **History**:

- **Timeline** lists the runs in order. Pick two runs to compare them case by case and see which assertions started or stopped passing.
- **Models** compares the results of different models.
- **Versions** lists the skill's versions.

Keep the old results when you revise a skill. A change should help on more cases than the ones you used to write it.

## Choose the model provider

Skill Studio runs evals with the provider you pick in the app. The default is `claude-cli`, your local Claude Code sign-in.

| Provider | What it uses |
| --- | --- |
| `claude-cli` | Claude Code on the machine (default) |
| `codex-cli` | The Codex CLI and its sign-in |
| `gemini-cli` | The Gemini CLI |
| `anthropic` | The Anthropic API, with `ANTHROPIC_API_KEY` |
| `openai` | The OpenAI API, with `OPENAI_API_KEY` |
| `openrouter` | OpenRouter, with `OPENROUTER_API_KEY` |
| `ollama` | A local Ollama server |
| `lm-studio` | A local LM Studio server |

Store API keys with `vskill keys set <provider>` (they go to `~/.vskill/keys.env`). From the terminal, `VSKILL_EVAL_PROVIDER` and `VSKILL_EVAL_MODEL` pick the provider and model for `vskill eval` commands, and `VSKILL_EVAL_TIMEOUT` sets the per-call timeout in seconds (default 300).

## Publish a new version

When the results are good, bump the version and publish. The **Publish** button commits the skill, pushes it to its GitHub repository and submits it to the verified-skill.com review queue, all inside the app. For an installed skill that Persi manages, **Push to all machines** installs that version on every machine saved in Persi. It appears only when the `specweave-studio` command is on the machine.

## A practical routine

1. **Choose a repeated task.** Start with a narrow outcome, such as checking a pull request against your team's review rules.
2. **Inspect the source.** Read the skill's `SKILL.md` and any tools or scripts it calls. A security scan is evidence to consider, not a guarantee of safety.
3. **Write test cases.** Include normal tasks, edge cases and known failures. Keep the expected outcomes separate from generated answers.
4. **Run a baseline and an A/B comparison.** Keep the task, model, tool access and starting state the same. Read the failures and the judge's reasons.
5. **Revise and rerun.** Check that the change helps on more than the cases you wrote it for. Keep the previous version and its results.
6. **Publish deliberately.** Choose the agent and the scope. Check the destination and its visibility before you send the skill anywhere.

## Read comparisons correctly

A comparison is useful when it answers one question: does this skill improve this task in this environment?

| Keep constant | Record |
| --- | --- |
| Inputs and expected outcomes | Skill source and version |
| Provider, model and generation settings | Model and harness versions |
| Tool access and initial workspace | Individual outputs and assertion verdicts |
| Evaluation procedure | Failures, costs and limitations |

A higher pass rate on a small test set does not prove general productivity gains or production safety. Review the outputs yourself, and rerun when the model, tools or harness changes.

## Where data goes

Skill Studio and your project files run locally. **Cloud model calls send the test prompts and the skill to the provider you select.** Publishing sends the skill to the GitHub repository and the review queue you chose, and tools a skill calls have their own data boundaries.

Private GitHub skills and public registry submissions are different workflows. Current vskill releases keep private skill content out of public platform requests. Still check the destination, the installed version and the provider before you work with sensitive material. Hosted private skills, versioned with a security scan on every version, are part of Pro, which is on a waitlist; see [Pricing](/pricing).

## Skill Studio and Persi

Persi does not include Skill Studio. Persi's **Settings > Skills** page lists the skills each agent loads on each machine, writes and publishes new skills and pushes versions to your other machines. It has no evals. When you want to test or release a skill, select **Release in Skill Studio** in the skill's sheet. Persi reuses a Skill Studio already running for that project folder, or starts `vskill studio --root <folder>` in the background, and opens the skill in your browser. This needs vskill installed with `npm i -g vskill`. See [Persi and Skill Studio](/docs/overview/studio/#persi-and-skill-studio) for the full comparison.

For every command and option, see the [vskill CLI reference](/docs/skills/vskill-cli). For the current interface and a recorded walkthrough, see the [Skill Studio guide on verified-skill.com](https://verified-skill.com/docs/studio).
