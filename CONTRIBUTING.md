# Contributing to Allium

Thanks for helping. This guide covers how the repo is laid out, how to try a change locally, how to run the checks and evals, and how to pick up a ticket.

## How the repo is laid out

The skills are the product. Everything else either packages them for a harness or checks them.

| Path | What it holds |
|---|---|
| `skills/<name>/SKILL.md` | The canonical source for each workflow: `allium` (entry point and loop), `elicit`, `distill`, `propagate`, `tend`, `weed` and `witness`. Edit these. |
| `skills/allium/references/` | Reference material the skills link to: the [language reference](skills/allium/references/language-reference.md), patterns, migration guides and the recommended loops. |
| `agents/<name>.md` | Thin Claude Code agent shells for `distill`, `propagate`, `tend`, `weed` and `witness`. They preload the matching skill through the `skills:` frontmatter field, so they carry almost no content of their own. |
| `.github/agents/<name>.agent.md` | **Generated.** Copilot and VS Code variants of the agents, with the skill body inlined. Never edit them by hand; see [Generated files](#generated-files). |
| `hooks/` | The post-edit hook that runs `allium check` (`allium-check.mjs`), the loop timing hook (`loop-trace.mjs`) and their tests. |
| `.claude-plugin/`, `.codex-plugin/` | Plugin manifests for Claude Code and Codex. |
| `.cursor/`, `.windsurf/`, `.aider.conf.yml`, `editors/jetbrains/`, `.pre-commit-hooks.yaml` | Per-editor verification recipes described in the README's [supported harnesses](README.md#supported-harnesses) section. |
| `.claude/rules/allium.md` | A compact rules file that Claude Code loads when editing `.allium` files. |
| `design/` | Design notes, such as [loop mode](design/loop-mode.md). |
| `scripts/` | `test-skills.mjs` (the validation suite CI runs) and `generate-multi-editor.mjs` (the generator). |

Some work lives in other repos:

- [allium-tools](https://github.com/juxt/allium-tools): the `allium` CLI and the `allium-lsp` language server. Checker bugs and new diagnostics go there.
- [allium-trials](https://github.com/juxt/allium-trials): the eval harness. See [Running the evals](#running-the-evals).
- The [`proposals` branch](https://github.com/juxt/allium/tree/proposals) of this repo: language proposals and review-panel reports. See [Changing the language](#changing-the-language).

## Setting up

You need:

- Node.js 22 or newer (CI uses 22). The scripts have no npm dependencies, so there is nothing to install.
- [Claude Code](https://code.claude.com/), the reference harness. It is the only harness that uses every layer, and the live tests drive it.
- The `allium` CLI from [allium-tools](https://github.com/juxt/allium-tools) (`brew tap juxt/allium && brew install allium` or `cargo install allium-cli`). The hook tests and the evals call it.

Fork the repo, clone your fork and branch off `main`.

## Trying a skill change locally

Point Claude Code at your checkout instead of the installed plugin:

```
claude --plugin-dir /path/to/your/allium
```

This loads the skills, agents, hooks and language server wiring from your working tree, the same way `scripts/test-skills.mjs --live` does. If you also have Allium installed from the marketplace, disable it while you test so you know which copy is answering.

Then run the skill you changed on a small project that has (or should have) a `.allium` file, and check the behaviour you meant to change. For a change to `distill` or `weed`, the evals give you a stronger signal than a manual run.

GitHub Copilot reads the skills and `.github/agents/` straight from the repository, so opening your checkout in agent mode exercises your branch, as long as you have regenerated the agent files.

## Generated files

`.github/agents/*.agent.md` are built from `skills/<name>/SKILL.md` and the shells in `agents/`. After changing either, regenerate them and commit the result with your change:

```
node scripts/generate-multi-editor.mjs          # rewrite the generated files
node scripts/generate-multi-editor.mjs --check  # exit 1 if anything is stale
```

CI fails if the generated files are out of date.

## Running the checks

```
node scripts/test-skills.mjs                    # every offline group; this is what CI runs
node scripts/test-skills.mjs structure links    # just the groups you name
node scripts/test-skills.mjs --live             # adds Claude Code smoke tests
node hooks/allium-check.test.mjs                # post-edit hook tests
node hooks/loop-trace.test.mjs                  # loop timing hook tests
```

The offline groups are free and take seconds. They check frontmatter and structure, relative links, consistency between skills, agents and manifests, portability (no Claude Code-only instructions in portable artefacts), generation, the loop docs, hand-off schemas and more. The script header lists every group.

`--live` runs a few probes through `claude --print` with Haiku and a small budget cap per call, so it spends API tokens or subscription usage. Run it when you touch how skills or agents are discovered, the hand-off records or the hooks.

Most of the `allium-check` hook tests run the real CLI, so they fail if `allium` is not on your `PATH`.

## Running the evals

Evals live in [allium-trials](https://github.com/juxt/allium-trials), kept apart from this repo so the agent under test can't read the answer keys. The plugin under test is a parameter, so you can trial your own branch against `main`:

```
# in a checkout of allium-trials, with allium/ (main) and allium-candidate/ (your branch) beside it
node run.mjs --arm baseline=../allium --arm candidate=../allium-candidate --runs 3
node compare.mjs baseline candidate
```

Use `--trial weed` for the weed trial; `distill` is the default. Running both arms in one invocation interleaves them, so model drift hits both equally. `compare.mjs` exits 1 if the candidate breaks the trial's quality guardrail. The trials need the `allium` and `claude` CLIs, and each run spends tokens or subscription usage.

Run the evals when you change what `distill` or `weed` does or how many tokens it spends. A change that saves tokens but costs quality is a regression. In the pull request, quote the comparison and the harness version and fixture hash from `summary.json`, so reviewers know which referee scored it. The [allium-trials README](https://github.com/juxt/allium-trials#readme) covers the scorers, the fixtures and the requirements-capture gauntlet.

## Picking up a ticket

- The [Allium Roadmap](https://github.com/orgs/juxt/projects/40) board shows what is planned, in progress and done. Tickets in **Todo** are open to pick up.
- Issues labelled [`good first issue`](https://github.com/juxt/allium/labels/good%20first%20issue) are a good place to start.
- Comment on the issue before you start, so two people don't do the same work. If the ticket leaves design choices open, say which way you plan to go and wait for a reply.
- If a skill won't load or misbehaves in a particular harness, name the harness in the issue.

## Changing the language

Changes to the language itself, such as new syntax, new constructs or new semantics, go through the [review panel](https://github.com/juxt/allium/blob/proposals/TEAM.md) on the `proposals` branch before any skill changes. [REVIEW.md](https://github.com/juxt/allium/blob/proposals/REVIEW.md) covers fixes to rough edges and [PROPOSE.md](https://github.com/juxt/allium/blob/proposals/PROPOSE.md) covers new features. Adopted proposals are numbered `ALP-NNN`.

When an adopted proposal also changes the checker, the allium-tools change usually needs to ship first. Say so at the top of your pull request.

## Pull requests

- Keep each pull request to one change, and say why in the description. Link the issue or roadmap ticket.
- Write commit messages and PR titles as short imperative sentences in sentence case, like the history: `Give the validate workflow a read-only token`, `Time subagents from start to stop`.
- Don't bump `VERSION` or the plugin manifest versions. Maintainers do that when they cut a release.
- Run `node scripts/test-skills.mjs` before you push, and the evals if your change affects `distill` or `weed`.
- If an AI agent helped, say so and describe how you checked its work. Raise issues and comments yourself.

By contributing you agree that your contributions are licensed under the project's [MIT licence](LICENSE).
