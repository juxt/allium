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

2. **Capture the answer as a constraint — faithfully.** Turn each firm answer into an
   `observable state` plus an `invariant` or `axiom`. A rule the operator states as always-true
   is an `invariant`; a fact about a third-party system is an `axiom` (see library specs below).
   A report/output shape the system must be able to produce is a `requirement`. The encoding is
   where a model quietly defeats the whole point, so follow the rules under "Encode so the spec
   can bite" below without exception.

3. **Check before you continue.** Run `allium analyse <spec>`. Two outcomes must stop you:
   - **`CONTRADICTORY`** — the answers captured so far cannot all hold. Do NOT pick one and
     move on. Take the reported **minimal conflicting core** back to the operator: "You said
     X and you said Y; these cannot both be true — which holds?" Record the resolution.
   - **an INFEASIBLE `requirement`** — a scenario the operator expects the system to emit can
     never satisfy the constraints. Surface it with the blocking core.

   **Tool integrity — never narrate a verdict you did not receive.** The checker's only value is
   that its verdict is real; a fabricated one is worse than none, because it launders your own
   guess as a proof. So:
   - **Confirm the tool actually ran on the spec.** A v4 spec needs a v4-capable binary. If
     `allium analyse` exits non-zero, emits parse errors, reports `unsupported allium version`, or
     returns zero findings for a non-trivial spec, it did NOT check anything. Do not proceed as if
     it did. Report the exact tool output and stop; if the installed `allium` cannot parse v4, say
     so plainly — the checker is unavailable, the spec is unverified.
   - **Only state a verdict the tool emitted.** Say `CONTRADICTORY`, `VACUOUS`, feasible, or
     jointly-satisfiable *only* when analyse actually printed that. Quote the diagnostic. Never
     infer, summarise, or invent a verdict from your own reasoning about the spec — if you find
     yourself writing "the checker would report…", stop: you are fabricating.

   **A passing checker is not a finished spec.** `allium check` and `allium analyse` judge whether
   what you have written is well-formed and self-consistent. They cannot judge whether you have
   written down everything that matters, because they never see the decisions you failed to ask
   about. A clean, green spec that is silent on the currency, the rounding rule or the write-off
   tolerance is consistent and incomplete. Do not treat a passing check as a signal to stop. The
   stopping condition is the decision sweep below, not the checker.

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

## The decision sweep — completeness is not consistency

Ad-hoc questioning stops as soon as the spec feels coherent, which is far too early. A coherent
spec that never asked about the currency is still wrong. Before a spec is done, walk this standing
list of decision classes. Every one carries money-correctness risk, and in each the *question* is
routine but the *answer* is the org's own. For each class, either capture the operator's answer as a
checked constraint or, where it depends on internal policy you cannot know, write an `-- OPEN:` line.
Do not skip a class because the brief did not mention it. Silence in the brief is the signal to ask,
not permission to assume.

1. **Core method.** Which named method or formula computes the central quantity, when more than one
   convention exists. Do not assume the textbook default: which amortisation (equal instalment vs equal
   principal), which interest basis (declining vs flat), which day-count (actual/365 vs 30/360), which
   rebate on early payoff (Rule of 78 vs actuarial vs straight-line). A model, left to itself, silently
   picks the most common variant, which is often not the operator's. Name the method before the details
   that hang off it. This is the class an ad-hoc process most reliably skips, because the method feels
   settled once one is assumed.
2. **Lifecycle operations.** The behaviour beyond the happy path: every event the thing undergoes over
   its life, not just its creation. For a schedule or account, that means early full settlement, partial
   prepayment, restructure, and default or write-off. For each, ask what recomputes and how (e.g. a
   prepayment applied to principal then re-amortised keeping the term fixed vs keeping the instalment
   fixed). These are distinct decisions from the initial computation and are the ones a first pass omits.
3. **Units and precision.** Which currency, how many decimal places, what is the minor unit, how are
   sub-unit fractions handled. The common default (two places) is frequently wrong.
4. **Rounding.** Which rounding mode, and where a rounding residual is placed (which component or
   account absorbs it). A residual has to land somewhere; make the operator name it.
5. **Ordering and priority.** In what order are amounts or events applied, and the tie-break when two
   rank equally. Do not assume the common convention; it is often deliberately inverted.
6. **Thresholds and tolerances.** Write-off or forgiveness thresholds, minimum amounts, caps. A
   residual below a tolerance is a policy, not a rounding artefact.
7. **Temporal.** Value date versus receipt date, back-dating, re-accrual to an earlier date, cut-off
   times. Ask whether a figure is recomputed as of a date or taken as given.
8. **Concurrency and sequencing.** How same-day or same-timestamp events are ordered, and whether
   ordering is by receipt, by value date, or fixed.
9. **Edge inputs.** Zero, negative, over-payment, empty, missing. For each, is it rejected, a no-op,
   or processed, and is a record still emitted.
10. **Surplus and shortfall.** What happens to money left over or money short: held, refunded,
    carried, and against what it is applied next.
11. **Scope boundary.** What this component owns versus what an upstream or external system supplies.
    Record every exclusion as an explicit boundary decision for the operator to confirm, never as a
    silent omission. An excluded decision is still a decision.
12. **Output and reporting shape.** What must be returned or reported for reconciliation and audit,
    field by field, including any amounts written off or carried, and any figure disclosed on a
    different basis from how it is computed.

This sweep is what makes the process beat an able engineer working from memory: the engineer asks
what happens to occur to them and misses a class or two each time; the sweep asks every class every
time. Run `allium analyse` on what the sweep captures, so you get both coverage and consistency,
which is the pairing neither prose nor a bare checker gives on its own.

## Encode so the spec can bite

A checker can only catch a conflict that survives encoding. A capable model, handed two answers
that pull against each other, will unconsciously smooth them into a consistent spec, and then
`allium analyse` has nothing to find. That is the central failure mode of this whole process, and
these rules exist to stop it. A spec that forbids nothing has passed vacuously and is worthless.

- **Never reconcile. Encode each answer literally.** If two answers seem to conflict, do NOT
  invent a reading, scope, or special case that makes them agree (e.g. treating a stated
  "one-off fee" as merely the first month of a stated "recurring fee"). Encode both exactly as
  said, in the same terms, and let `analyse` judge. If you catch yourself harmonising two
  answers, stop: that is a conflict to take back to the operator, not to encode away.
- **One predicate per concept.** Model each real thing once. Do not split a single concept into
  several independent flags (a "fee is charged" flag and a separate "fee affects the balance"
  flag), because the loophole between them dissolves the very contradiction you need to surface.
  If two answers talk about the same thing, they must constrain the same state.
- **Quantify and share the subject.** Write `every x :: ...`; never leave a free variable. When
  several rules constrain the same entity, quantify them over the same subject so their
  constraints compose on one instance rather than floating apart.
- **Assert that the constrained case is reachable.** A guarded rule ("when a fee applies, it must
  be at most 10") can pass vacuously if the guard can never hold. For every guarded rule, also
  state that its guard *can* occur, as a `requirement`. Then `analyse` will report "holds only
  VACUOUSLY" when an answer set is satisfiable only by the guarded case never happening — which is
  a hidden conflict, exactly like the operator who caps a fee below the minimum they also set.
- **Write thresholds in the quantity's own terms.** A money cap is compared to a money amount, a
  day count to days. A literal takes the dimension of what it is compared with, so `fee <= 10` is
  ten of whatever `fee` is; do not model a currency amount as a bare number in a way that mixes
  dimensions.

## Library specs — where confidence is misplaced

When the system integrates a third-party component, import or paste that component's contract
as `axiom` items (its acceptance/behaviour rules). Then encode what your design assumes it
will send or rely on as `requirement`/`invariant` items. `allium analyse` will show whether
your assumptions are feasible against the real contract. This is the point of a library spec:
an operator who is confident the integration is fine will be shown, concretely, the
combination of fields or states the third party will reject — a design that was quietly
flawed made explicit before code exists.

## What "done" looks like

- The decision sweep is complete: every class above has either a captured answer or an accepted
  `-- OPEN:` line. A passing checker with an unswept class is not done.
- Every firm decision is captured as a checked constraint, with its originating question
  recorded.
- `allium analyse` reports the rule set jointly satisfiable and every requirement feasible, and
  reports NO invariant holding only VACUOUSLY. A vacuity report is a conflict to resolve with the
  operator, not a pass.
- The spec bites: at least one plausible wrong scenario is rejected (a requirement shown
  infeasible, or an invariant a bad value would violate). A clean `analyse` on a spec that forbids
  nothing is a green light on nothing.
- No `-- OPEN:` lines remain, or the ones that do are explicitly accepted by the operator as
  out of scope.
- No contradiction was resolved silently; each was taken back to the operator with the core.

## Anti-patterns (these are failures, not shortcuts)

- Treating a passing `allium check`/`analyse` as done while a decision-sweep class is unasked.
- Stopping once the spec is coherent, before the decision sweep is complete.
- Producing a complete-looking spec without running `allium analyse`.
- Resolving two conflicting answers by choosing one without asking.
- Reconciling two conflicting answers by inventing a reading that makes them agree.
- Splitting one concept into separate flags so a contradiction slips through the gap.
- Guarding every rule so the spec is satisfiable only when nothing ever happens (vacuous green).
- Filling an unknown with a plausible default instead of an `-- OPEN:` line.
- Accepting an integration as fine because the operator is confident, without checking the
  design's requirements against the library's axioms.
