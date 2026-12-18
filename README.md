# Allium

The specification language that talks back: [allium-lang.org](https://allium-lang.org/).

## What this is

Allium is a skill for clarifying intent during agentic engineering. The LLM builds and maintains a behavioural specification alongside your code, capturing what the system should do in a form that persists across sessions. Paired with a CLI that validates syntax and draws semantic inferences, it catches design gaps, surfaces implications you missed and generates tests from the formal behaviours of your system.

It also works in reverse. Point Allium at code you already have and it distils a specification of how the system behaves, surfacing bugs and edge cases the code never made explicit.

## Command-line tooling

The [Allium CLI](https://github.com/juxt/allium-tools) checks specs for structural problems and generates tests. It catches things language models can't do reliably on their own: tracing data flow across rules, verifying that every entity lifecycle can reach a terminal state, spotting dead ends. The LLM uses these findings to ask better questions and produce more complete specs.

The skills work without the CLI, falling back to the language reference, but installing it means every edit is formally checked and the results feed straight into the conversation.

Install via [Homebrew](https://brew.sh/) or [crates.io](https://crates.io/crates/allium-cli):

```
brew trust juxt/allium && brew tap juxt/allium && brew install allium
```

```
cargo install allium-cli
```

After installing the CLI, you might need to restart Claude CLI before Allium CLI becomes available to Claude Code.

See the [allium-tools repo](https://github.com/juxt/allium-tools) for details.

## How it works

You keep a `.allium` file alongside your code, setting out what the system should do rather than how it does it. It contains entities, which describe the things in the system and their shape, and rules. Each rule has three parts: a _when_ that names the triggering event, a _requires_ that lists the preconditions, and an _ensures_ that states the outcomes. The spec and the code are two representations of the same system, one behavioural and one concrete, and much of the value comes from comparing them against each other, and against the tests that connect them. Because the behaviour is written as structure rather than prose, contradictions show up on their own: two rules with incompatible preconditions expose the conflict without a powerful model having to notice it.

Two directions feed the spec, and a loop keeps it, the tests and the code in agreement:

```
        intent ──/elicit──►  ┌───────────────┐  ◄──/distill── existing code
       (forward)             │ .allium spec  │              (backward)
                             └──────┬───┬────┘
                          /tend     │   │   /weed
                      (edit spec)   │   │  (reconcile with code)
                                    ▼   ▼
                                /propagate
                             (generate tests)
```

`/elicit` works forward from intent through conversation; `/distill` works backward from existing code, filtering out implementation detail. `/tend` makes targeted edits as requirements change; `/weed` finds where spec and code have diverged and reconciles them in either direction; `/propagate` generates tests from the spec so the implementation is checked against specified behaviour. `/allium` is the entry point: point it at your project and it routes you to the right one. The [skills table](#skills-and-agents) below covers each in detail.

## The Allium loop

Agentic coding runs as a loop. The agent gathers context, takes action, verifies the result and repeats until the goal is met. Verification is the phase that decides quality, because the loop needs a signal it can trust to tell _green_ from _done_. Allium is built for that loop and takes on its hardest parts: a verification signal at the level of behaviour, and context that doesn't drift between sessions.

```
   gather context ───▶ take action ──────▶ verify ─────────▶ repeat
   /elicit · /distill   /propagate → tests   run tests          until
   → the spec           then implement       → /weed            converged
   (durable context)                         → CLI checks
          ▲                                        │
          └──────────────── revise intent ◀────────┘
              /tend, when verify shows the SPEC
              (not the code) was wrong
```

Gathering context means producing the spec, working forward from intent with `/elicit` or backward from existing code with `/distill`. The spec persists, so meaning carries from one session to the next instead of being re-read from the code each time. Taking action starts with `/propagate`, which turns the spec into tests, the contract you then implement against. For new behaviour, confirm those tests fail first, since a generated test that is already green is either already covered or vacuous.

Verification runs the tests, then `/weed` to check that spec and code still agree, then the CLI's structural checks. A pass at this level means the behaviour is right, not just that the unit tests are green. The loop repeats until spec, tests and code agree and no questions remain open. It can re-enter at any phase: when verification shows the spec itself was wrong, you revise intent with `/tend` instead of patching the code, the way real development turns up requirements by building rather than assuming them fixed from the start.

Two entry points run the same loop:

- **Spec-first** (new features): `/elicit → /propagate → implement → /weed`, looping `/tend → /propagate` as requirements change.
- **Code-first** (existing code): `/distill → review → /propagate → run against the code → /weed`, repeated per area until a pass finds nothing new.

See [recommended loops](skills/allium/references/recommended-loops.md) for the full walkthrough, both diagrams, exit conditions and the implementation prompt. This is the "agentic loop" framing now common in AI engineering; for background see [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works) and [Loop Engineering](https://thenewstack.io/loop-engineering/).

## Get started

Allium works with Claude Code, Codex, Copilot, Cursor, Windsurf, Aider, Continue and 40+ other tools. How you install depends on your editor, but the skills are the same everywhere. See [supported harnesses](#supported-harnesses) for the full matrix and what each one gets.

**Claude Code** via the [JUXT plugin marketplace](https://github.com/juxt/claude-plugins):

```
/plugin marketplace add juxt/claude-plugins
/plugin install allium
```

**Codex** via the [JUXT plugin marketplace](https://github.com/juxt/claude-plugins):

```
codex plugin marketplace add juxt/claude-plugins
codex plugin add allium@juxt-plugins
```

**Cursor, Windsurf, Aider, Continue and other skills-compatible tools:**

```
npx skills add juxt/allium
```

**GitHub Copilot** reads skills and agents from the repository automatically. No installation needed.

**Other editors:** If your editor doesn't read from `.agents/skills/`, symlink the installed skills into wherever it does look (e.g. `ln -s .agents/skills/allium .continue/rules/allium`, or `mklink /J` on Windows). Use a symlink rather than copying; the skill files contain relative links to reference material that a copy would break.

Once installed, type `/allium` to get started. Allium examines your project and points you at the best next move — usually driving the whole loop end to end, or a single skill like distilling a spec from existing code or building one through conversation. Once you're familiar with the individual skills, you'll likely invoke them directly.

Jump to what [Allium looks like in practice](#what-this-looks-like-in-practice).

## Supported harnesses

Allium is built to be portable. The skills are plain Markdown and the CLI is a standalone binary, so any tool that can follow instructions and run `allium check` can use it. Whether a harness is supported comes down to one thing: it needs to read Anthropic-style skills or an `AGENTS.md` file. If it does, `npx skills add juxt/allium` installs the skills and they run. The harnesses named below are the ones we provide install paths and per-editor setup for; anything else works through that same standard.

Allium reaches a harness through up to four layers. Harnesses differ in how many of them they can use.

- **Skills.** The six workflows (`/allium`, `/elicit`, `/distill`, `/propagate`, `/tend`, `/weed`), and the core of Allium. Any agent that reads Anthropic-style skills or an `AGENTS.md` can run them.
- **Autonomous agents.** `tend` and `weed` running in their own context. This needs a harness with a subagent concept.
- **Automatic verification.** A post-edit hook runs `allium check` and feeds the results back in the same turn. This needs an edit hook.
- **Live diagnostics.** The [`allium-lsp`](https://github.com/juxt/allium-tools) language server, for go-to-definition, hover and inline errors. This needs an LSP client.

| Harness                                                                                                         | Skills | Agents | Auto-verify |  LSP   | Install      |
| --------------------------------------------------------------------------------------------------------------- | :----: | :----: | :---------: | :----: | ------------ |
| Claude Code                                                                                                     |   ✓    |   ✓    |      ✓      |   ✓    | Plugin       |
| Codex                                                                                                           |   ✓    |   —    |  git hook   | manual | Plugin       |
| GitHub Copilot (agent mode)                                                                                     |   ✓    |   ✓    |  git hook   |   —    | Reads repo   |
| Cursor                                                                                                          |   ✓    |   —    |   recipe    |   —    | `npx skills` |
| Windsurf                                                                                                        |   ✓    |   —    |   recipe    |   —    | `npx skills` |
| Aider                                                                                                           |   ✓    |   —    |   recipe    |   —    | `npx skills` |
| JetBrains (Junie)                                                                                               |   ✓    |   —    |   recipe    | manual | `npx skills` |
| Any other skills or `AGENTS.md` reader (Continue, Cline, Zed, Gemini CLI, opencode, Amp, Kilo Code, Factory, …) |   ✓    |   —    |  git hook   | manual | `npx skills` |

**recipe** means we ship an editor-specific config you turn on once: Cursor and Windsurf edit hooks, Aider's `lint-cmd`, or a JetBrains File Watcher. **git hook** means verification runs through the harness-agnostic [pre-commit hook](.pre-commit-hooks.yaml) or a manual `allium check`, rather than live in the loop. **manual** LSP means the `allium-lsp` server works with the editor's language client, but you wire it up yourself. Only the Claude Code plugin does that for you.

Claude Code is the reference harness. It uses every layer, and we test against it first. Everything else runs the same skills. The differences are in verification and live diagnostics, not in the language or the workflows.

### Not supported

Allium needs an agent that can read and maintain a spec. A couple of categories are out of scope by design.

- **Autocomplete-only assistants.** These predict the next token. They don't follow a skill or drive a loop, so there is nothing for Allium to attach to. GitHub Copilot's agent mode is supported, but its plain ghost-text completions are not.
- **Harnesses with no way to load instructions.** If a tool can't read a skill, an `AGENTS.md` or a rules file, you can't point it at Allium.

If a tool in either group gains an instruction-following agent, we'll add it.

### Reporting issues

If a skill won't load or misbehaves on one of the harnesses above, tell us. [Raise an issue](https://github.com/juxt/allium/issues) and name the harness. If your harness runs the skills but has no automatic verification or live diagnostics, that's a capability gap rather than a fault: run `allium check` from the git pre-commit hook or by hand, and wire up `allium-lsp` if your editor has a language client. Autocomplete-only tools have no agent for the skills to attach to, so Allium won't run there.

How editors discover skills and agents is still settling, and we ship the most portable formats we can. If your editor doesn't pick something up, tell us which one.

## Skills and agents

Allium provides five skills, an entry point and two autonomous agents.

| Skill                                                        | Purpose                                                                                                                                                                                                                 |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/allium <goal or prompt>`                                   | Entry point. Give it a goal and it drives the whole loop to convergence — gather context, take action, verify, repeat — running the other skills as phases; give it a single task and it routes you to the right skill. |
| `/elicit <feature idea>` (or `/allium:elicit`)               | Build a spec through structured conversation.                                                                                                                                                                           |
| `/distill <codebase area>` (or `/allium:distill`)            | Extract a spec from existing code.                                                                                                                                                                                      |
| `/propagate <optional constraints>` (or `/allium:propagate`) | Generate tests from a spec.                                                                                                                                                                                             |
| `/tend <optional constraints>` (or `/allium:tend`)           | Targeted changes to existing specs.                                                                                                                                                                                     |
| `/weed <optional constraints>` (or `/allium:weed`)           | Find and fix divergences between spec and code.                                                                                                                                                                         |

How skills appear depends on your editor. Some show the fully qualified form (`/allium:weed`), others show the short form (`/weed`), and some support both. If one form isn't recognised, try the other. The entry point is `/allium` — because its name matches the plugin, its fully qualified form is `/allium:allium` (the same `plugin:skill` rule as every other skill); either invokes it. Skills also auto-trigger when you open or edit `.allium` files.

Tend and weed are also available as autonomous **agents** that run in their own context, keeping Allium syntax out of your main session. Claude Code picks up agents from `agents/`, Copilot from `.github/agents/`. How editors discover skills and agents is still settling; we make these available in the most portable formats we can and expect to consolidate as conventions stabilise. If your editor doesn't pick something up, [raise an issue](https://github.com/juxt/allium/issues).

For larger codebases, distillation and other ambitious tasks may need several passes to capture everything. Consider an iterative approach like the [Ralph Wiggum loop](https://ghuntley.com/ralph/), repeating until there's nothing further to do.

## Why not just point the LLM at the code?

Within a session, meaning drifts: by prompt ten or twenty, the model is pattern-matching on its own outputs rather than the original intent. Across sessions, knowledge evaporates entirely. Modern LLMs navigate codebases effectively, but the limitation appears when you need to distinguish what the code _does_ from what it _should do_. Code captures implementation, including bugs and expedient decisions. The model treats all of it as intended behaviour.

Precise prompting helps, but precise prompting means specifying intent: which behaviours are deliberate, which constraints must be preserved. You end up writing descriptions of intent distributed across your prompts. Allium captures this in a form that persists. The next engineer, or the next model, or you next week, can understand what the system does and what it was meant to do.

## Why not capture requirements in markdown?

Markdown provides no framework for surfacing ambiguities and contradictions. You can write "users must be authenticated" in one section and "guest checkout is supported" in another without the format highlighting the tension. Capable models may resolve such ambiguities silently in ways you didn't intend; weaker models may not recognise that alternatives existed.

Allium's structure makes contradictions visible. When two rules have incompatible preconditions, the formal syntax exposes the conflict. The model doesn't need to be clever enough to spot the issue in prose; the structure does that work.

## Iterating on specifications

The specification and the code evolve together. Writing and refining a behavioural model alongside implementation deepens your understanding of both the problem and your solution. Questions surface that you wouldn't have thought to ask; constraints emerge that only become visible when you try to formalise them.

Two processes feed this growth: **elicitation** works forward from intent through structured conversations with stakeholders, while **distillation** works backward from implementation to capture what the system actually does, including behaviours that were never explicitly decided. When distillation and elicitation diverge, you've found something worth investigating.

See the [elicitation guide](skills/elicit/SKILL.md) and the [distillation guide](skills/distill/SKILL.md) for detailed approaches.

## On single sources of truth

A common objection is that maintaining behavioural models alongside code violates the single source of truth principle. But code captures both intentional and accidental behaviour, with no mechanism to distinguish them. Is that authentication quirk a feature or a bug? The code can't tell you. You need something outside the code to even articulate "this behaviour is wrong". Engineers already accept this in other contexts: type systems express intent that code must satisfy, tests assert expected behaviour against actual behaviour. These aren't duplication. The gap between spec and code surfaces questions you need to answer, and that redundancy is what makes the system resilient.

## What Allium captures

Allium provides a minimal syntax for describing events with their preconditions and the outcomes that result. The language deliberately excludes implementation details such as database schemas and API designs, focusing purely on observable behaviour.

```allium
rule RequestPasswordReset {
    when: UserRequestsPasswordReset(email)

    let user = User{email}

    requires: exists user
    requires: user.status in {active, locked}

    ensures:
        for t in user.pending_reset_tokens:
            t.status = expired
    ensures:
        let token = PasswordResetToken.created(
            user: user,
            created_at: now,
            expires_at: now + config.reset_token_expiry,
            status: pending
        )
        Email.created(
            to: user.email,
            template: password_reset,
            data: { token: token }
        )
}
```

This rule captures observable behaviour: when a password reset is requested, if the email matches an active or locked account, existing tokens are invalidated, a new token is created and an email is sent. It says nothing about which database stores the token or which service sends the email, because those decisions belong to implementation.

The same syntax works whether you're capturing infrastructure contracts or operational policy. A circuit breaker specification describes behaviour that typically lives in library defaults, Grafana alerts and architecture docs, never in any formal specification:

```allium
entity CircuitBreaker {
    service: ExternalService
    status: closed | open | half_open
    opened_at: Timestamp?
    failures: Set<Failure> with circuit_breaker = this
    recent_failures: failures where occurred_at > now - config.failure_window
    failure_rate: recent_failures.count / config.window_sample_size
    is_tripped: failure_rate >= config.failure_threshold
}

config {
    failure_threshold: Decimal = 0.5
    failure_window: Duration = 30.seconds
    window_sample_size: Integer = 20
    recovery_timeout: Duration = 10.seconds
}

rule CircuitOpens {
    when: circuit_breaker: CircuitBreaker.is_tripped
    requires: circuit_breaker.status = closed

    ensures:
        circuit_breaker.status = open
        circuit_breaker.opened_at = now
}

rule CircuitProbes {
    when: circuit_breaker: CircuitBreaker.opened_at + config.recovery_timeout <= now
    requires: circuit_breaker.status = open

    ensures: circuit_breaker.status = half_open
}
```

The [language reference](skills/allium/references/language-reference.md) covers entities, rules, triggers, relationships, projections, derived values, surfaces and actor declarations. The [v1 to v2 migration guide](skills/allium/references/migration-v1-to-v2.md) and [v2 to v3 migration guide](skills/allium/references/migration-v2-to-v3.md) cover what changed between versions and how to upgrade existing specs.

Allium has no compiler and no runtime. It is purely descriptive, defined entirely by its documentation. LLMs already function as pseudocode compilers, executing informal descriptions into working code. A well-structured behavioural language ensures that what gets compiled is what you actually meant. The behavioural model is the primary artefact; the code that implements it is secondary.

## What this looks like in practice

### Allium surfaces implications you missed

A customer's account was suspended for a terms of service violation. They've appealed and the team wants to let them back in.

---

**_> A customer says they can't reset their password. Their account was suspended last month but they've appealed and we want to let them back in. Can you enable password reset for suspended users?_**

✻ Your Allium requires `user.status in {active, locked}` for password resets. This user's status is `suspended`, so the reset is blocked by design. Reactivating through password reset would bypass your `AccountReinstated` rule, which requires admin approval and logs an audit trail.

✻ Should we reinstate the account through the existing admin flow first, then let them reset their password? Or create a new `AccountReinstatedViaAppeal` rule that combines both steps with the audit trail intact?

**_> Reinstate through the admin flow first. The audit trail matters._**

---

Without Allium, the LLM would have relaxed the status check, accidentally creating a backdoor around an admin control. The behavioural model caught that password reset and account reinstatement are separate concerns with different approval requirements.

### Knowledge persists across sessions

A developer starts a new session days later, working on a different feature.

---

**_> Add a free trial. New subscribers get their first month at no charge._**

✻ Your Allium has a constraint here. `SubscriptionCreated` ensures a payment is processed and `InvoiceGenerated` requires `invoice.amount > 0`. A free first month would need to bypass both.

✻ Should the trial skip invoice generation entirely, or create a zero-value invoice for the audit trail? And should the `PaymentMethod` still be captured upfront, or only when the trial converts?

**_> Create a zero-value invoice and capture the payment method upfront._**

---

The developer never mentioned invoicing or payment method capture. The Allium did, from a session that ended days ago. Without it, the LLM would have implemented the trial with no awareness of these constraints, and the gaps would have surfaced in production.

### The loop in motion

A developer asks for a feature and lets the loop run to convergence.

---

**_> Add gift cards to checkout._**

✻ I'll capture this as a spec first (`/elicit`). One thing to pin down before building: can a gift card be combined with a promo code, or are they mutually exclusive?

**_> Mutually exclusive._**

✻ Spec updated. Generated tests with `/propagate` and ran them — 4 new tests, all failing as expected (red). Implementing against them now.

✻ Tests green. `/weed` flagged a divergence: the code lets a gift card pay for shipping, but the spec scopes it to goods only. Fixing the code to match the spec.

✻ Re-ran: tests pass, `/weed` clean, no open questions. Spec, tests and code agree — converged.

---

The loop did the work: elicitation forced the promo-code decision up front, the red step proved the tests were real, and verification (`/weed`) caught a drift the passing tests didn't. The agent stops when the three artefacts agree, not when the code merely runs.

## Verification

When the CLI is installed, `.allium` files are validated automatically after every write or edit. Diagnostics appear inline and the model fixes issues in the same turn.

**If the CLI is missing**, the first time you edit a `.allium` file the post-write hook surfaces a one-time notice explaining what the CLI adds and prompting the model to offer to install it for you — with the right command for your platform, and a single confirmation. The notice fires only once per machine (and never once the `allium` binary is on your `PATH`), so editing without the CLI stays quiet after that. The "shown once" marker normally lives in your cache directory; if that isn't writable it falls back to a `.allium-cli-notice-shown` file in the project root (worth adding to `.gitignore`). Only if neither location is writable does the notice recur — in which case it tells you so and hands off to manual installation.

**Live diagnostics in Claude Code.** The Claude Code plugin also wires the `allium-lsp` language server, so Claude receives checker errors, go-to-definition and hover for `.allium` files immediately after each edit, without a separate `allium check` invocation. The language server is **not bundled** with the plugin — install the `allium-lsp` server from the [allium-tools repo](https://github.com/juxt/allium-tools) and make sure the `allium-lsp` binary is on your `PATH`. If it isn't found, Claude Code reports `Executable not found in $PATH` in the `/plugin` Errors tab and falls back to CLI checking.

## Language governance

Every change to Allium is debated by a [nine-member review panel](https://github.com/juxt/allium/blob/proposals/TEAM.md) before adoption. Each panellist represents a distinct design priority: simplicity, machine reasoning, composability, readability, formal rigour, domain modelling, developer experience, creative ambition and backward compatibility. The panel exists to surface tensions that any single perspective would miss.

The panel operates in two modes. [Reviews](https://github.com/juxt/allium/blob/proposals/REVIEW.md) evaluate fixes to rough edges in the existing language, where the default is to fix the problem if a good fix exists. [Proposals](https://github.com/juxt/allium/blob/proposals/PROPOSE.md) evaluate new features and ambitious changes, where the default is to leave the language alone unless the case for change is strong. Both follow the same debate protocol: present, respond, rebut, synthesise, verdict.

## Feedback

We'd love to hear how you get on with Allium. Success stories, rough edges, missing features, things that surprised you. Drop us a line at [info@juxt.pro](mailto:info@juxt.pro) or [raise an issue](https://github.com/juxt/allium/issues) if you have a specific request.

## About the name

Allium is the botanical family containing onions and shallots. The name continues a tradition in behaviour specification tooling: Cucumber and Gherkin established botanical naming as a convention in behaviour-driven development, followed by tools like Lettuce and Spinach.

The phonetic echo of "LLM" is intentional, reflecting where we expect these models to be most useful. "Know your onions" means to understand a subject thoroughly, and Allium consolidates scattered intent into an explicit form that models can reference reliably.

Like its namesake, working with Allium may produce tears during the peeling, but never at the table.

## Star History

<a href="https://www.star-history.com/?repos=juxt%2Fallium&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=juxt/allium&type=date&theme=dark&legend=top-left&sealed_token=ATV6CpoJ8Tmy9jznSB4ugWLaUwHO8PbXbIcjgpFCAlQ0_vX1gyGmi2UX8qQe-LCeT2AEGuu09J8k9sgqzjuXMCSDIco3iJPnuaQAi_Y06rBbUVyu7ZScow" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=juxt/allium&type=date&legend=top-left&sealed_token=ATV6CpoJ8Tmy9jznSB4ugWLaUwHO8PbXbIcjgpFCAlQ0_vX1gyGmi2UX8qQe-LCeT2AEGuu09J8k9sgqzjuXMCSDIco3iJPnuaQAi_Y06rBbUVyu7ZScow" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=juxt/allium&type=date&legend=top-left&sealed_token=ATV6CpoJ8Tmy9jznSB4ugWLaUwHO8PbXbIcjgpFCAlQ0_vX1gyGmi2UX8qQe-LCeT2AEGuu09J8k9sgqzjuXMCSDIco3iJPnuaQAi_Y06rBbUVyu7ZScow" />
 </picture>
</a>

---

## Copyright & License

The MIT License (MIT)

Copyright © 2026 JUXT Ltd.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
