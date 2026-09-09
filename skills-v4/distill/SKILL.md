---
name: distill-v4
description: "Distil an Allium v4 specification from existing code. Use to reverse-engineer a v4 spec from an implementation, capture what a codebase does in v4 terms, or document behaviour as v4 invariants/axioms. Uses the v4 CLI (allium check/analyse) in a loop to validate the spec and make it conform to the code."
---

# Distillation (v4)

Extract a v4 specification from existing code. Code tells you *how*; the spec captures *what*
must always hold and *why* it matters. The discipline is to separate the load-bearing
behaviours — the invariants a change must never break — from incidental implementation
detail, and to state them precisely enough that the v4 checker can work with them.

Read the v4 language reference (`../allium/references/language-reference-v4.md`) for syntax:
`component`, `entity`, `observable state`, `action … requires … ensures …`, and the
role-tagged predicates `invariant` / `axiom` / `requirement`. v4 is strongest at constraints
and invariants; that is what to distil.

## Scope first

Name the subset of the codebase you are specifying and what you deliberately exclude
(infrastructure, logging, legacy paths). For any code path, ask "if we rebuilt this from
scratch, would this be in the requirements?" — yes goes in the spec, no does not. Record scope
as comments at the top of the spec.

## The loop — distil, check, conform

Do NOT hand in a spec you have not run through the checker. Each cycle:

1. **Distil** the salient behaviours into `observable state` plus `invariant` items (a
   property that must always hold) or `axiom` items (a background truth the code relies on).
   Prefer the smallest set of load-bearing invariants; the rest of the code is machinery
   serving them.

   **Write ABSOLUTE invariants, not only relational ones.** A spec built only from relations
   *between outputs* (`principal = emi - interest`, balances roll forward, sums conserve) is
   BLIND to value errors that keep the structure self-consistent: measured on 144 real loan
   traces, a relational-only spec caught 0/144 wrong-interest mutants, while the same spec plus
   one absolute invariant `interest(p) = rate_factor(p) * outstanding_start(p)` caught 144/144.
   So wherever the code computes an output from an input by a rule (interest from a rate, a fee
   from a base, a total from a rate and term), pin it with a `given` reference definition and an
   invariant that ties the output to that input — `given monthly means rate / 1200`,
   `invariant interest_law means every p :: interest(p) = monthly * outstanding_start(p)`. The
   `/` division operator and `given k means <expr>` reference constants exist for exactly this.
   Relational invariants catch omitted/mismatched parts; absolute invariants catch wrong values.
   A gate needs both.

   For those absolute invariants to be checkable, the trace the monitor runs on MUST carry the
   reference INPUTS (the rate, the base). Note in the spec which inputs the monitor needs; an
   invariant referencing a `given` that is absent from the trace is silently skipped — false
   comfort. Emitting the input is part of making the spec a working gate.

2. **Check.** Run `allium check <spec>` and fix every error — undeclared names, malformed
   predicates, bad structure. Then run `allium analyse <spec>`: if it reports the invariants
   CONTRADICTORY (with a minimal core), you have mis-stated a behaviour — two of your
   invariants cannot both hold, which the real code does; reconcile against the code.

   **Only trust a verdict the tool actually emitted.** A v4 spec needs a v4-capable binary. If
   `check`/`analyse` exits non-zero, prints parse errors, reports `unsupported allium version`, or
   returns no findings on a non-trivial spec, it checked nothing — report the exact output and stop,
   do not treat the spec as verified. Never state CONTRADICTORY, clean, or satisfiable unless analyse
   printed it; quote the diagnostic rather than inferring one from your own reading of the spec.

3. **Conform.** Re-read the code and ask, for each invariant, does the code actually enforce
   it, and is any load-bearing behaviour still missing? Add what is missing; correct what is
   wrong. Loop until the spec both checks clean and faithfully mirrors the code — usually a
   few iterations.

4. **Validate against runtime, not just by reading.** Reading is where over-claims and blind
   spots hide; two mechanical checks catch them. **Faithfulness:** drive the real code over a
   grid of inputs, record execution traces, and run each invariant against them
   (`allium monitor-schedule <spec> <trace>`). An invariant that fails on real output is an
   *over-claim* — you asserted something stronger than the code does (e.g. "every instalment is
   equal" when the last one differs). The monitor names it with an exact residual. Note any
   invariant the monitor cannot evaluate (a `given` absent from the trace): unmonitorable
   invariants give false comfort. **Completeness:** perturb the recorded outputs in several
   *kinds* of behaviour break (corrupt an inter-period link, flip a monotonicity, break a
   conservation sum) and re-run the monitor. A break the spec does not detect is a *blind spot* —
   a behaviour the spec does not constrain. Report the detection rate and list the blind spots;
   they are what the spec does not cover, and what a reader must not assume it does.

## Park what you cannot pin

Running non-interactively (no user to ask), do not guess an unconfirmed judgement — whether a
behaviour is intended or accidental, an actor's identity, a scope boundary. Write it as an
`-- OPEN: <question>` line rather than inventing an answer, and list the parked questions at
the end.

## Honesty about the language

If a behaviour is real and load-bearing but v4 cannot state it cleanly — an arithmetic or
temporal property the constructs do not carry elegantly — say so explicitly as an
`-- OPEN: v4 cannot express <behaviour> cleanly: <why>` line rather than forcing an awkward
encoding. Those are the most useful findings: they show where the language must grow.

## The spec is a partial floor, not a ceiling

A distilled spec is always incomplete — it captures the load-bearing behaviours, not every
correctness property. State this at the top of the spec, verbatim, so nothing downstream reads
more assurance into it than it carries:

```
-- This spec is a PARTIAL FLOOR. A change that satisfies every invariant here is NOT thereby
-- proven safe. It constrains only the behaviours listed; anything outside them (idempotency,
-- account correctness, negative/edge inputs, concurrency, absolute values) is unconstrained and
-- must be judged independently. Known blind spots from validation: <list, or "none recorded">.
```

This is not boilerplate. A reviewer or agent given a spec treats "does not violate the spec" as
"safe" unless told otherwise, and will *notice* an out-of-scope bug yet wave it through as "out of
scope". The floor framing flips that: it makes the real risk block the change instead of the spec
excusing it, without making the reviewer timid about genuinely safe refactors. Carry the blind
spots from step 4 into the header so the floor is honest about where it is thin.

## Keep it tight — the spec is read and implemented downstream

A distilled spec is not just checked, it is *read* by another model to write, extend or reconstruct code
from it. An over-long spec degrades that: a mid-tier model reproduces a verbose spec less faithfully, and a
very long one can exhaust the downstream context entirely. Benchmarks bear this out — the same behaviour
distilled tersely was ported reliably where a bloated version broke or overflowed. So make the spec as tight
as its checkability allows:

- **No verbatim code dumps.** State the *rule*, not a transcription of the implementation. If a comment
  restates what an invariant already says, cut it.
- **Factor shared structure.** Declare an entity, enum or given once; do not repeat it per invariant.
- **Every line load-bearing.** Prefer four precise invariants to twelve loose ones. Prose commentary earns
  its place only where it records a genuine OPEN question or blind spot.
- **Concise is not incomplete.** Tightening never drops a checked invariant — it removes redundancy, not
  coverage. If you cannot shorten without losing a load-bearing behaviour, keep the behaviour.
- **Never tighten away an algorithm.** Conciseness applies to *declarative* obligations, which carry
  redundancy. A computational recipe (a check-digit rule, a rounding/doubling sequence, a solver) has no
  redundancy — every step is the behaviour. "Tightening" such a spec into an abstract invariant
  ("the check digit is valid") is not compression, it drops the behaviour: a reader can no longer
  reconstruct it and the code falls to a structure-only floor. Measured on ISIN: a tightened spec's best
  port managed 9/21 (structure only, no working check digit) where a step-carrying spec reached 20/21. So
  where the behaviour *is* an algorithm, keep its steps — state them explicitly or reference the procedure —
  and do not distil it into a bare invariant. Better still, ask whether an algorithmic recipe belongs in a
  behavioural spec at all (it is the weakest fit; see the reconstruction-fidelity boundary).

## Done

- Every load-bearing behaviour is a checked invariant/axiom, or an explicit OPEN line.
- `allium check` is clean and `allium analyse` reports the invariants jointly satisfiable.
- Each invariant traces to code that enforces it; nothing load-bearing is silently dropped.
- Faithfulness validated: every monitorable invariant holds on real execution traces (over-claims
  removed); unmonitorable invariants flagged.
- Completeness probed with a mutation battery; detection rate and blind spots recorded.
- The partial-floor header is present, with the measured blind spots listed.
