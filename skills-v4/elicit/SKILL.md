---
name: elicit-v4
description: "Build an Allium v4 specification through structured discovery, using the sound checker in the loop. Use when creating a v4 spec from requirements: gather constraints, land answers durably to disk, and refuse to act on what is not clear. Surfaces contradictions and infeasible integrations rather than guessing."
---

# Elicitation (v4)

The purpose of this skill is discipline, not speed. A model told to build will fill gaps in
its understanding with educated guesses and quietly resolve contradictions in its own
favour. This process does the opposite: it forces ambiguity into the open, lands every
answer durably to disk, and uses `allium analyse` to prove — soundly — that the captured
constraints can actually hold together before anything is built on them.

Read the v4 language reference (`../allium/references/language-reference-v4.md`) for syntax.

## The loop

Work in small cycles. Each cycle:

1. **Ask, don't assume.** Identify the next area of uncertainty and ask the operator a
   specific, answerable question. Prefer questions whose answer changes the design. Record
   every question and its answer as a comment block at the top of the spec, so the record
   of decisions is durable and reviewable.

2. **Capture the answer as a constraint.** Turn each firm answer into an `observable state`
   plus an `invariant` or `axiom`. A rule the operator states as always-true is an
   `invariant`; a fact about a third-party system is an `axiom` (see library specs below).
   A report/output shape the system must be able to produce is a `requirement`.

3. **Check before you continue.** Run `allium analyse <spec>`. Two outcomes must stop you:
   - **`CONTRADICTORY`** — the answers captured so far cannot all hold. Do NOT pick one and
     move on. Take the reported **minimal conflicting core** back to the operator: "You said
     X and you said Y; these cannot both be true — which holds?" Record the resolution.
   - **an INFEASIBLE `requirement`** — a scenario the operator expects the system to emit can
     never satisfy the constraints. Surface it with the blocking core.

4. **Park what is unclear — but only what is genuinely unclear.** Distinguish two cases,
   because over-surfacing wastes the operator's attention as surely as guessing wastes their
   trust:
   - A point that standard domain practice or the brief settles: state your answer as a
     constraint, so the operator can *confirm or correct* it. Do not surface it as a question.
   - A point that depends on this org's internal policy or specifics and cannot be known
     without asking (a threshold, which entity, an internal carve-out, a bespoke workaround):
     write `-- OPEN: <question>` and do NOT guess. Fabricating an org-specific specific you
     cannot know is the primary failure this skill exists to prevent.
   The spec is not finished while OPEN lines remain. (Measured: this distinction keeps a full
   100% catch of org-specific unknowns while cutting over-surfacing of inferable points from
   8/8 to 1/8.)

## Library specs — where confidence is misplaced

When the system integrates a third-party component, import or paste that component's contract
as `axiom` items (its acceptance/behaviour rules). Then encode what your design assumes it
will send or rely on as `requirement`/`invariant` items. `allium analyse` will show whether
your assumptions are feasible against the real contract. This is the point of a library spec:
an operator who is confident the integration is fine will be shown, concretely, the
combination of fields or states the third party will reject — a design that was quietly
flawed made explicit before code exists.

## What "done" looks like

- Every firm decision is captured as a checked constraint, with its originating question
  recorded.
- `allium analyse` reports the rule set jointly satisfiable and every requirement feasible.
- No `-- OPEN:` lines remain, or the ones that do are explicitly accepted by the operator as
  out of scope.
- No contradiction was resolved silently; each was taken back to the operator with the core.

## Anti-patterns (these are failures, not shortcuts)

- Producing a complete-looking spec without running `allium analyse`.
- Resolving two conflicting answers by choosing one without asking.
- Filling an unknown with a plausible default instead of an `-- OPEN:` line.
- Accepting an integration as fine because the operator is confident, without checking the
  design's requirements against the library's axioms.
