---
title: "Connections library: compare and manage MCP servers across your agents"
sidebar_label: Connections library
description: "Settings > Integrations > MCP servers in Persi shows which MCP servers Codex, Claude Code and your other agents have declared on each machine and in each project, what each state means, how to add or turn off a server, and what the library never reads."
---

# Connections library

Each coding agent keeps its own list of MCP servers in its own file. The Connections library in Persi reads those files on a machine and lays them side by side, so you can see what Codex has that Claude Code does not, and what a project adds on top.

## Open it

Open **Settings > Integrations > MCP servers** and select the machine you want to look at. It lists your servers there and the tools that have each one. Choose **Compare by AI tool** for a matrix of the MCP servers set up in Codex, Claude Code and any other supported tool found on that machine, such as Gemini CLI, Cursor or OpenCode. Select a cell to see its source file, its scope, the other declarations with the same name, and who owns access to it. **Refresh configurations** reads the machine again.

Open a project's **Environment** to include that project's own configuration from its registered checkout. User declarations are shared across projects; project and private-project declarations can override them. Connections that Persi itself manages keep their own per-project tool grants.

## Change a server

Select a server to **Turn off**, **Turn on** or **Remove** it, or choose **Add to all tools** to copy it to the other tools on that machine. **Add a server**, under the list, sets up a new one in the tools you pick. Each change edits the tool's own configuration file. Persi shows the change before it saves, and **Undo** puts the file back.

You need permission to write files and use the terminal on that machine. Without it, the page is read-only.

## What each state means

| State | Meaning |
|---|---|
| Enabled | A supported command or URL is declared and turned on. This does not prove sign-in, project trust or that a session can use it. |
| Disabled | An explicit disable was found in the files read. |
| Invalid declaration | The entry has no supported transport or a broken structure. |
| Not set up | No matching declaration in the files read. **Can add** means another tool's entry can be copied here. |
| Unknown | A source could not be read or the list was cut short, so "not set up" cannot be claimed. |

Offline, denied, loading and failed scans show separately from an empty list. Matching names across agents are a comparison aid; they do not prove the servers or accounts are the same.

## What it reads

On the selected machine:

- Codex: `$CODEX_HOME/config.toml` (default `~/.codex/config.toml`), and in a project its `.codex/config.toml`.
- Claude Code: the user `.claude.json` (respecting `CLAUDE_CONFIG_DIR`), and in a project its `.mcp.json`, its private project entry in the user file, and the user, project and local settings for explicit disables.
- Any other supported tool: that tool's own user file, such as `~/.gemini/settings.json` or `~/.cursor/mcp.json`.

Codex project tables inherit fields they leave out from the user entry with the same name. In Claude Code, private-project declarations override shared project declarations, which override user declarations.

## What it never does

- Reading the page launches no server, makes no network request and changes nothing. Persi edits a tool's configuration only when you choose to add, turn on, turn off or remove a server.
- It never returns command text, arguments, URLs, headers, environment values or credentials to the browser; only names, scopes and states.
- It accepts a registered project, never a file path typed in a browser, and needs filesystem read permission on the machine.
- Each file is read up to 2 MiB and 200 declarations.

Grants in Persi control the calls Persi itself manages. The library does not import the agents' own connections into those grants, and it does not enforce what a native agent may call.

Reference: [Connections library](https://github.com/anton-abyzov/persi/blob/main/docs/connections-library.md) in the Persi repository, which also describes plugin servers and sign-in checks.
