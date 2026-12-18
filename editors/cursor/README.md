# Cursor integration

Run `allium check` automatically after Cursor edits a `.allium` file, using Cursor's `afterFileEdit` hook.

`npx skills add juxt/allium` installs only the skills. It does not install the hook, so this setup is a separate, one-time step per project.

## Prerequisites

- The skills installed (`npx skills add juxt/allium`, see [Get started](../../README.md#get-started))
- [Node.js](https://nodejs.org) on your PATH
- The `allium` CLI on your PATH (see [Command-line tooling](../../README.md#command-line-tooling)). Without it, the hook prints a one-time notice about installing the CLI instead of checking.

## Setup

Run these from your project root. They copy two files from this repository: `hooks/allium-check.mjs` and `.cursor/hooks.json`. The command in `hooks.json` (`node ./hooks/allium-check.mjs`) is relative to the project root, so both files must sit at those paths.

```
mkdir -p hooks .cursor
curl -fsSL -o hooks/allium-check.mjs https://raw.githubusercontent.com/juxt/allium/main/hooks/allium-check.mjs
```

If you already have a `.cursor/hooks.json`, do not overwrite it. Add this entry to its `hooks.afterFileEdit` list instead:

```json
{ "command": "node ./hooks/allium-check.mjs" }
```

Otherwise, fetch the shipped file:

```
curl -fsSL -o .cursor/hooks.json https://raw.githubusercontent.com/juxt/allium/main/.cursor/hooks.json
```

If you have a clone of this repository, copy `hooks/allium-check.mjs` and `.cursor/hooks.json` from it to the same paths instead. If Cursor doesn't pick up the hook, restart it.

## What it does

When Cursor edits a `.allium` file, the hook runs `allium check` on it and reports the findings. Edits to other files are ignored. If the CLI is missing, the first run on this machine prints a one-time install notice.

## Check the setup

This runs the hook outside Cursor, with the kind of input Cursor sends. Install the CLI first. The install notice shows only once per machine, so if this check shows it, Cursor won't. Replace the path with a real `.allium` file in your project:

```
node -e 'console.log(JSON.stringify({file_path: process.argv[1], workspace_roots: [process.cwd()]}))' "$PWD/specs/example.allium" | node ./hooks/allium-check.mjs
```

If the spec has problems, you'll see the findings from `allium check`. If it passes, the command prints nothing, apart from a one-time notice if your CLI is out of date. The hook is also silent when the path doesn't exist, isn't a `.allium` file, or is outside the project, so to see output, add a deliberate mistake to the spec and run it again. An error such as `Cannot find module` means `hooks/allium-check.mjs` isn't at the project root. This confirms the hook runs; it doesn't confirm Cursor's side, which depends on your Cursor version.

If you see the install notice, the CLI isn't on your PATH. Later runs print nothing until you install it. To have the notice show again, delete `allium/cli-install-notice-shown` from your cache directory (`$XDG_CACHE_HOME`, or `~/.cache` if that isn't set), or `.allium-cli-notice-shown` from the project root.
