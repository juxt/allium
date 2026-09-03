---
name: implement-v4
description: "Implement code from an Allium v4 spec — including a dependency's library spec — so the spec makes the code more correct and never less. Use when writing or generating an implementation guided by a spec or a library contract. Enforces the spec as a floor, not a ceiling, and reconciles every obligation into the running code before finishing."
---

# Implementation (v4)

A spec is only worth using to write code if it can never make the code worse. That is not
automatic. A model handed a spec quietly does two harmful things, and this skill exists to
forbid both. It treats the spec as the whole job — a *ceiling* — and drops the ordinary
robustness a plain implementation would have had. And it satisfies the spec on paper while the
code does something else. The discipline here is to use the spec as a floor and to reconcile
every obligation into the running code before finishing.

Read the v4 language reference (`../allium/references/language-reference-v4.md`) for syntax.

## The two rules

Neither is optional. Skip either and a spec can ship worse code than no spec at all.

1. **The spec is a floor, not a ceiling.** It names properties you MUST guarantee. It does not
   relieve you of everything else a correct implementation needs. Write the code to do the task
   as well as you would with no spec in hand, *plus* everything the spec requires. If you catch
   the obligation list narrowing your attention — you stopped deduplicating, stopped validating
   input, stopped handling the error a plain version would have handled, because it "wasn't in
   the spec" — that is the ceiling failure. Stop and widen back.

2. **Reconcile every obligation into the code before you finish** (the `weed` step). For each
   obligation in the spec, point to the exact line of code that realises it *in behaviour* — not
   a comment restating it, not an invariant echoed as a docstring. If an obligation is asserted
   in the spec but not realised in the code, the code is wrong: fix it. A spec that says
   `applied(m) implies deduped(m)` over code that deduplicates nothing has not been implemented,
   it has been decorated.

## The loop

1. **Enumerate the obligations.** List every property the code must honour. For a library-spec
   dependency, these are the contract's guarantees your consumer must satisfy (run
   `allium analyse <contract> <your-design>` and read which promises it does NOT entail) plus any
   `rely` you depend on. Write the list down; you will check each item by name. The obligations a
   library spec carries are precisely the ones you could not have known to write yourself — treat
   them as load-bearing, not as suggestions.

2. **Implement to the floor.** Write the code to do the task well and to honour every obligation.
   Rule 1 governs here: the obligation list is a lower bound on correctness, never an upper one.

3. **Reconcile (weed).** Walk the list. For each obligation, cite the line that realises it. The
   strongest form of this step is to *generate a test per obligation* (`propagate`) and run it: a
   passing obligation-test is far better evidence than re-reading the code. Where the CLI is not
   available, derive the test by hand from the obligation. Any obligation without a realising line
   — or with a failing test — is an unfinished bug, not a stylistic gap.

4. **Confirm it bit, or was inert.** Finish only when either the spec *caught* something (the
   first draft missed an obligation and you fixed it) or every obligation was already realised. It
   must never have *removed* correctness the baseline would have had. That is the never-worse
   guarantee stated as an exit check.

## Library-spec dependencies

When the code consumes a third-party component that ships an Allium contract, the flow is fixed:
reference the contract, `allium analyse` your design against it until it SATISFIES every
obligation, then implement so the code realises each one. Do not collapse this to "read the
contract and code from memory" — that is the read-then-code shortcut this skill replaces, and it
is where obligations get satisfied on paper only. The contract's value is that it names the
constraints the dependency's authors know and you do not; the analyse step is what forces your
design to actually meet them before any code exists.

## What "done" looks like

- Every obligation has a cited line of code that realises it in behaviour, ideally a passing
  generated test.
- The implementation is at least as robust as one written with no spec. Never worse.
- No obligation is satisfied only on paper.
- For a library dependency, `allium analyse` reports your design SATISFIES the contract, and the
  code realises what the design promises.

## Anti-patterns (these are failures, not shortcuts)

- **Spec as ceiling.** Implementing only the stated invariants and dropping the defensive code a
  plain implementation would have written unprompted.
- **Paper-satisfied obligation.** The spec says `applied implies deduped`; the code deduplicates
  nothing. The design SATISFIES the contract; the implementation does not.
- **Decoration.** Restating an invariant as a comment or a variable name and calling it realised.
- **Skipping reconciliation** because the code "looks right." The whole point is that looking
  right is exactly how paper-satisfied obligations survive.
- **Read-then-code from a library contract**, skipping the analyse-until-SATISFIES step, so the
  obligations you could not have guessed never actually enter the design.

## Why this is a skill and not a paragraph

Measured (p6 code-reliability eval). A spec *can* make code worse than none: an early flow where the
agent authored its own design and then hand-coded scored below the no-spec control, because the spec
became a ceiling and was never reconciled. The two rules above are the guard against that. In a
controlled three-way comparison (no spec / naive "implement the contract" / this skill), the skill was
never below baseline — +19 points on a textbook task and +75 on a bespoke one — and took a bespoke
dependency whose obligations are not guessable from its API from a 25% baseline to 100%. Specifying a
design *without* the dependency's library spec scored zero: you cannot realise an obligation you never
heard of. The reconcile rule is what stops a known obligation being satisfied on paper but not in code;
the floor rule is what stops the spec quietly removing correctness the baseline would have had.

## Interaction with other tools

- **elicit / distill** (v4) produce the spec; this skill consumes it.
- **propagate** generates the obligation tests that make reconciliation evidence-based rather than
  by-eye. Use it for step 3 whenever it is available. (v3 skill today; a v4 port is pending — until
  then, generate the obligation test by hand from each contract promise.)
- **weed** is the same reconciliation applied to *existing* code. This skill is weed run forwards, as
  the code is written, rather than as an after-the-fact audit. (Also v3 today; v4 port pending.)
