# Allium v4 language reference

v4 is a small, sound-checkable core. It describes a system as observable state plus
constraints over it, and the CLI checks those constraints soundly. Unlike v3 it has no
lifecycle/rule/trigger constructs yet; it is strongest at constraints, consistency,
feasibility, case-splits and runtime invariants. Every file begins with `-- allium: 4`.

## Top-level

    -- allium: 4
    component <Name>
      ...items...
    end

- `component <Name> … end` — the unit of specification.
- `contract <Name> … end` — an interface a component `satisfies`.
- `use <target> as <alias>` — import (cross-module resolution is still parked; the surface exists).

## Items (inside a component)

- `entity <Name>` — a domain object the state ranges over.
- `observable state <pred>(<Entity>) : <type>` — an observable fact. `: bool` for a boolean
  predicate; a named type (e.g. `: Uti`) for a value field used in equalities.
- `given <name> : <type>` — a context parameter.
- `action <name>(<x> : <Entity>) requires <pred> ; ensures <pred>` — a guarded action. The
  set of an entity's actions forms a case-split; the guards should be disjoint and exhaustive.
- `invariant <name> means <pred>` — a property that must always hold; monitored at runtime.
- `axiom <name> means <pred>` — a background truth (e.g. a third-party contract's rule).
- `requirement <name> means <pred>` — a scenario the system emits; must be feasible against
  the axioms.
- `guarantee` / `rely` / `fault` / `establish` / `init` — further role-tagged predicates.

## Predicate language

- Boolean: `and`, `or`, `not`, `implies`.
- Comparison: `=`, `<>`, `<`, `>`, `<=`, `>=`, `in`.
- Quantifiers: `every x :: <body>`, `some x :: <body>`, `no x :: <body>`, `exists x :: <body>`
  (an optional `: T` types the variable: `every x : Report :: …`).
- Application: `pred(x)`. Past state in an invariant: `old(pred(x))`.

## The CLI (what makes v4 worth using)

- `allium check <file>` — parse, name-resolution, well-formedness.
- `allium analyse <file>` — the sound checks, all model-free and reproducible:
  - **consistency**: are the invariants/axioms JOINTLY satisfiable? On failure it reports
    `CONTRADICTORY` with the **minimal conflicting core** — the smallest set of rules that
    cannot hold together.
  - **feasibility**: can each `requirement` be satisfied together with the axioms? An
    infeasible requirement reports the **blocking core** of axioms.
  - **case-split**: are an entity's action guards disjoint and exhaustive? Overlaps name the
    clashing actions; gaps give a witness.
- `allium monitor <file> <trace>` — evaluate the invariants over an execution trace (point,
  past-temporal via `old`, and relational/quantified), reporting violations with a witness.

## Worked example

    -- allium: 4
    component Reporting
      entity Report
      observable state cleared(Report) : bool
      observable state has_ccp_lei(Report) : bool
      axiom cleared_needs_lei means cleared(r) implies has_ccp_lei(r)
      invariant lei_only_if_cleared means has_ccp_lei(r) implies cleared(r)
      requirement a_cleared_report means cleared(r) and has_ccp_lei(r)
    end

`allium analyse` on this reports the rule set jointly satisfiable and the requirement
feasible. Add a second axiom `no_lei means not has_ccp_lei(r)` and the requirement becomes
INFEASIBLE, blocked by `cleared_needs_lei` and `no_lei` — the contradiction surfaced, not
silently resolved.
