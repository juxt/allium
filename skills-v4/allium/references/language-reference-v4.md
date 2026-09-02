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
- `transitions <obs>` — a lifecycle state machine over an enum observable. Sugar: it desugars to a
  guarded action per edge, a legality invariant (a change to `<obs>` is only a declared edge), and a
  finality invariant per terminal — so illegal transitions are *checked*, not just documented. Surface:
  ```
  transitions status
    initial created                       -- the start state (explicit; nothing is implied)
    created -> paid
    paid    -> shipped when funds_cleared(e)   -- an edge may carry a `when` guard
    shipped -> delivered
    terminal delivered                    -- a state that is never left
  ```
  A `when` guard becomes part of legality: the transition is legal only if the guard held before, so
  taking it without the guard breaks the legality invariant. Boolean, enum and arithmetic guards are all
  enforced (an arithmetic guard like `balance(e) <= 0` is checked by the arithmetic tier). `->` is the one
  arrow token; no braces. Without an `initial` (or a hand-written `init`), the start state reads as
  unreachable.

## Predicate language

- Boolean: `and`, `or`, `not`, `implies`.
- Comparison: `=`, `<>`, `<`, `>`, `<=`, `>=`, `in`.
- Quantifiers: `every x :: <body>`, `some x :: <body>`, `no x :: <body>`, `exists x :: <body>`
  (an optional `: T` types the variable: `every x : Report :: …`).
- Application: `pred(x)`. Past state in an invariant: `old(pred(x))`. Field/attribute of an
  entity or period: `field(p)`, also writable as `p.field`.
- Reference definitions: `given k means <expr>` binds a name to a value or function derived from
  inputs; `let k = <expr>` is accepted as an alias for the same thing. Use these for input-anchored
  constants (`let f = annual_rate_pct / 1200`) so invariants tie behaviour to inputs, not to itself.
- Adjacent-period / next-step laws need an ORDERING predicate — do not quantify two variables freely.
  For "the next period rolls forward from this one" write the successor guard, not every pair:
    - right: `every p :: every q :: follows(q, p) implies outstanding_start(q) = outstanding_start(p) - principal(p)`
    - wrong: `every p :: every q :: outstanding_start(q) = ...` (constrains ALL pairs; over-constrains
      under `monitor`, though it still passes `check`). The ordering predicates are `follows`, `precedes`,
      `before`, `after`, `next`, `succ`.

## Write canonical v4, not the look-alike dialect

A model distilling a spec tends to reach for a colon-block, OCaml-flavoured dialect. v4 uses
keyword-delimited bodies. Translate as you write:

| you may reach for                     | write instead                                  |
|---------------------------------------|------------------------------------------------|
| `invariant name:` then body on a line | `invariant name means <body>` (one clause)     |
| `each p in schedule: <body>`          | `every p :: <body>`                            |
| `each p where COND: <body>`           | `every p :: COND implies <body>`               |
| `a ^ b` (power)                       | supported now (right-assoc, prec > `*`)        |
| `p.field` / `field(p)`                | either; both parse                             |
| `let f = e` / `x == y`                | either; both parse (`==` = `=`, `let` = given) |

The check-fix loop will catch the rest, but starting canonical means fewer rounds.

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
  - **preservation** (inductive invariants): does each `action` maintain each `invariant`? For an action
    that `ensures` a state change without an adequate guard, it reports `action X can break invariant Y`
    with a witness pre-state AND a suggested fix (`To fix, guard it: requires …`, the weakest
    precondition). It checks the whole invariant *conjunction* as the pre-state (so an invariant that is
    only inductive given the others is not spuriously flagged), covers plain and single-variable
    `every p ::`/`no p ::` invariants, and both fragments: the **boolean** fragment via SAT and, for
    numeric state (e.g. `withdraw` breaking `balance >= 0`), the **linear-arithmetic** fragment via the
    simplex. When `init` is present and every action preserves an invariant, it reports the positive
    result `invariant Y is INDUCTIVE` (established by init + preserved by all actions ⇒ holds in every
    reachable state — a genuine safety proof). It also flags an `init` that does not establish an
    invariant. This whole class of bug has no execution trace, so `monitor` cannot reach it.
  - **state-guarded arithmetic preservation** (mixed enum/boolean+arithmetic): an invariant that couples a
    finite state to an arithmetic bound — an enum guard `outcome(o) = success implies out(o) >= 0` (also
    over a numeric sum-type payload field) or a boolean flag `active(x) implies balance(x) >= 0` — is owned
    by neither the pure-enum/boolean nor the pure-arithmetic tier. It is checked by case-splitting on the
    guard: for each action the checker decides whether the guard still holds afterwards (from the action's
    effect on that state and its own `requires`) and whether the bound held before, then runs the linear
    VC. So `record` setting `out = -3` under `success`, or `drain` setting `balance = -1` while `active`, is
    caught; an action that only fires when the guard is false is not; and an action that turns the guard
    *on* must establish the bound. The guard may be a conjunction of finite conditions, positive or
    negated (`outcome = success and phase <> pending implies count >= 0`), and may mix in an arithmetic
    condition (`status = healthy and wm >= 5 implies wm <= 10`); the bound applies only where the whole
    guard holds after the action. When every action maintains a guarded bound it reports the positive
    `state-guarded invariant Y is PRESERVED` (an invariant is only engaged by an action that touches its
    states). It also checks the base case: if `init` activates the guard but the initial arithmetic state
    can violate the bound, it reports `init does not establish state-guarded invariant Y` (honouring
    `where`-refinements on inputs, so a bound the spec's own assumptions guarantee is not falsely flagged).
    A bound both established by `init` and preserved by every action is reported `INDUCTIVE` (a full proof
    that it holds in every reachable state wherever its guard is active); one only shown preserved is
    `PRESERVED`. Sound: any unmodellable term abandons the pair rather than raise a false alarm.
  - **conditional arithmetic** (`if/then/else`): an invariant `payment = if late then base + 5 else base`
    with a boolean/enum condition is mixed reasoning — it expands to two polarity-guarded bounds
    (`late implies payment = base + 5`, `not late implies payment = base`) and is checked by the
    state-guarded machinery. Common for tiered rates, late fees and grace conditionals; no longer
    mislabelled a nonlinear unchecked term.
  - **relational preservation**: for a two-entity universal invariant — uniqueness, mutual exclusion,
    segregation (`every a :: every b :: (active(a) and active(b)) implies a = b`) — does an action that
    modifies one entity break the relation against another? Reports `action X can break relational
    invariant Y`. Bounded two-entity instantiation, boolean fragment. The design-time counterpart of the
    runtime uniqueness/no-double-spend monitor checks.
  - **conservation preservation**: an aggregate invariant `total = sum p :: balance(p)` is preserved by an
    action iff the change it makes to the total equals the change to the sum. The sum is treated as an
    opaque quantity with the update `S' = S + Σ (over the action's entities) of the body delta`, so a debit
    that shrinks a balance without adjusting the total is caught (`action X can break conservation invariant
    Y`), an action that inflates the total alone is caught, and a balanced two-entity transfer (deltas
    cancel) is proven safe. Single actions, total-only actions, and two-entity transfers; sound (skipped if
    not a clean `linear = single-sum` shape). The design-time counterpart of the runtime double-entry gate.
  - **coverage report**: per component, which reasoning engine each invariant was checked at (boolean or
    linear-arithmetic), and every invariant left unchecked with the reason (a product of two unknowns, a
    division by an unknown, a power, an existential, three-plus entities) and the `monitor` fallback.
    Nothing is skipped silently; you always know what was and was not statically established. In this
    spirit a two-entity invariant over a numeric key (uniqueness or ordering, e.g. `every a :: every b ::
    reg(a) and reg(b) and a <> b implies prio(a) <> prio(b)`) is reported as NOT preservation-checked: it
    is beyond the boolean relational fragment and the arithmetic tier is single-entity, so no action is
    verified to preserve it. The tool says so rather than let a coverage line imply it is covered.
  - **refinement**: a `component X satisfies (_ : Contract)` is verified — X's invariants must ENTAIL
    every promise the contract makes (boolean promises via SAT, linear-arithmetic ones via the simplex,
    and STATE-GUARDED ones — `active implies balance >= 0` — by case-splitting on the finite guard: X's
    unconditional bounds plus its bounds guarded by the same condition must entail the promised bound).
    Reports `X SATISFIES contract C` or names the promise the detail fails to guarantee. Lets a detailed
    layer be checked against an abstract contract, so the contract can be trusted without reading the
    detail. Layers may use different vocabulary bridged by a `given` definition (inlined), refinement
    chains across levels, and a contract may itself `satisfy` a higher contract. **Assume-guarantee**: a
    component's `rely` items are available as assumptions, so it can discharge a promise conditionally; the
    verdict then states "assuming its rely-conditions, which the environment must provide".
  - **finality / transition invariants**: an invariant using `old` (e.g. `old(settled) implies settled` —
    never un-settle) is a two-state property; preservation checks that no action can break it (turn the
    flag back), reporting the offending action, and proves it INDUCTIVE when no action can.
  - **lifecycle states**: a state's type may be an enum, `observable state status(O) : { created | paid |
    shipped }`, and the checker treats it as exactly one value (so `status = paid` and `status = created`
    are mutually exclusive). `action`s move it (`requires status = created ensures status = paid`), and
    preservation reasons over the lifecycle. `terminal status(o) = delivered` declares an end state, which
    desugars to a finality invariant (the state is never left) and is proved automatically. A reachable
    non-terminal state from which no action can fire is reported as a STUCK state; a declared enum value
    that no `init` or action ever produces is reported as a DEAD (unreachable) lifecycle state — only for
    enum states an action actually writes, so an enum input is not flagged.
  - **sum types (payload-carrying variants)**: a state's variants may carry their own fields,
    `observable state outcome(E) : { success { outputs : Number } | failure { error : Text } }`. The tags
    are still exactly-one, and a payload field is present ONLY in its variant: reading `outputs(e)` is
    well-formed only where `outcome(e) = success` is established (under that guard, or an action `requires`
    it); reading it elsewhere is an error. This makes an illegal field access unrepresentable by
    construction, stronger than a status field with per-field presence checks.
  - **refinement types (`where`)**: a typed declaration may carry a refinement predicate,
    `observable state balance(A) : Money where balance(a) >= 0` or `given rate : Rate where rate >= 0`.
    The value is constrained by the predicate. This desugars to an invariant `refine[<name>]` that every
    pass checks: init must establish it and every action must preserve it, so an unguarded `withdraw` that
    could drive `balance` negative is caught, a guarded one is proved. The constraint lives on the type,
    stated once, rather than as a separate invariant a reader has to connect back to the value.
  - **bmc** (bounded model checking): for a boolean state machine, does any execution from `init` reach a
    state violating an invariant? Reports `invariant Y is REACHABLY VIOLATED in k step(s)` with the
    minimal action-sequence counterexample (`init -> authorize -> void -> capture`). Complements
    preservation: induction *proves* safety, BMC *witnesses* a reachable bug. Bounded (≤6 steps) and
    restricted to literal-effect actions with a fully-pinned `init`; silence means no counterexample
    within the bound, not a proof (the inductive result is the proof).
  - **lifecycle traces**: for enum state machines (every `observable state` enum-typed, `init` pinning
    each, guarded enum transitions), the same reachable-counterexample search runs by explicit-state
    walk of the lifecycle graph — `invariant Y is REACHABLY VIOLATED in k step(s): init -> pay -> ship`
    with the shortest action sequence and the failing state's valuation (`reaches {status = shipped}`).
    Exact, not bounded-approximate: a reported trace is a real execution. When instead the reachable graph
    closes within the bound (a step adds no new state), every un-violated invariant is `PROVED SAFE: no
    reachable state violates it (explicit-state, N reachable state(s) explored to fixpoint)` — an exact
    proof over the whole finite lifecycle, stronger than k-induction. Complements the enum preservation
    check the way BMC complements boolean preservation. Branching transitions are supported: an effect
    `ensures phase(e) = if ok(e) = good then done else failed` resolves the branch against each concrete
    state during the walk, so a lifecycle whose successor depends on a condition is explored exactly.
- `allium monitor <file> <trace>` — evaluate the invariants over an execution trace (point,
  past-temporal via `old`, and relational/quantified), reporting violations with a witness.
  - Trace lines are `entity=<id> field=value …` (bools as `T`/`F` or `1`/`0`); period traces use
    `period=<i> …` and end with a `given …` line. Numeric/schedule specs use `monitor-schedule`.
  - **Emit derived reference inputs at full precision, not display precision.** An absolute invariant
    like `interest = rate_factor * outstanding` false-alarms at large balances if `rate_factor` is
    rounded to a few decimals in the trace: the rounding error times a large balance exceeds a penny
    tolerance. This is a trace-adapter artifact, not a tolerance defect (a proportional tolerance does
    not fix it, because the error scales with the balance, not with the interest being compared). Emit
    the factor at ~10+ decimals and it holds exactly.
  - **Give each event its own `entity=<id>` when the invariant compares distinct entities.** A
    relational quantifier (`every a :: every b :: …`, uniqueness, no-double-spend) ranges over the
    DISTINCT entities in the trace. Events with no `entity=` all collapse to one anonymous entity, so
    the quantifier is vacuously true and earlier state is overwritten — a green pass that checked
    nothing. The monitor now WARNS on this, but author traces with explicit identity from the start.
    A single-entity temporal spec (`is_capture(p) implies old(is_auth(p))`, one lifecycle per stream)
    legitimately reuses one entity; a relational spec (auth and capture are different events) needs
    distinct ids. Match the trace's identity to the spec's entity model.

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

## Consuming a spec: it is a partial floor, not a ceiling

A v4 spec constrains only the behaviours it names. It is always incomplete, so satisfying every
invariant does NOT prove a change correct — idempotency, account correctness, edge/negative inputs,
concurrency and absolute values are typically unconstrained. Any agent that uses a spec to review,
guide or generate code MUST be instructed, in its own prompt, to treat the spec as a floor: a change
must not violate it, AND the agent must independently flag any correctness, safety or data-integrity
risk the spec does not mention. "Does not violate the spec" is not "safe".

This instruction has to live in the CONSUMING agent's prompt, not merely as a header comment in the
spec. A reviewer whose prompt frames the spec as the gate ("a change must not violate this") will
*notice* an out-of-scope bug and still wave it through as "out of scope"; a passive partiality header
does not reliably override that framing. Present the spec with the floor instruction and the effect
reverses — the real risk blocks the change — without making the reviewer timid about genuinely safe
refactors. Where a spec has been validated (distil step 4), carry its measured blind spots into the
instruction so the reviewer knows exactly where the floor is thin.

`if <cond> then <a> else <b>` is a conditional VALUE (tiered rates, grace conditionals): `rate = (if bal > 10000 then 5 else 10)`. All are evaluated by the monitor at runtime, and static `analyse` now also checks them where they reduce to the linear/piecewise-linear fragment: an `if` over a boolean/enum condition expands to two guarded bounds, and `min`/`max`/`abs` contribute their derived linear bounds (`X = min(a,b)` gives `X <= a`, `X <= b`; `abs` gives `X >= a`, `X >= -a`, `X >= 0`). Genuinely nonlinear terms (an `if` over an arithmetic condition, a product of two unknowns, `^`) remain runtime-only.

round(x, n) rounds to n decimals (bankers/half-even) so a spec can assert an exact interest/fee value. Limit: the runtime monitor uses f64, so exact decimal tie-breaking may differ from BigDecimal; non-tie cases are exact.
