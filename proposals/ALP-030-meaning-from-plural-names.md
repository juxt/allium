# ALP-30: Meaning derived from English plural forms

**Status**: adopt
**Constructs affected**: relationships, entity collections, projections, `for` clauses, surface `let` bindings
**Sections affected**: Entities (relationships, entity collections), Field types, Validation rules, Glossary

## Problem

Two parts of the language take their meaning from whether a name is an English plural.

The first is relationship cardinality. The reference says "the relationship name determines the cardinality":

```
invitation: Invitation with candidacy = this    -- singular name: at most one
slots: InterviewSlot with candidacy = this      -- plural name: a collection
```

The two declarations have the same form. Only the spelling of the field name tells the reader, the checker and the test generator whether `invitation.status` or `slots.count` is valid. Renaming `slots` to `slot_list` changes its type.

The second is the set of all instances of an entity. The reference says "the pluralised type name refers to all instances of that entity" and asks authors to "use natural English plurals":

```
for user in Users where notification_setting.digest_enabled:
    ...
```

`Users` is never declared. Its meaning depends on recognising it as the plural of `User`.

English plurals are irregular, so neither rule has a precise definition. The language has no rule for `Person`, `Criterion`, `Child`, `Analysis` or `Datum`, and none for words whose singular and plural are the same, such as `Series`, `Feedback` or `Staff`. A relationship named `feedback` or `staff` has no defined cardinality.

## Evidence

The two checkers approximate English in different ways, and both accept or reject names that a reader would judge differently.

The Rust checker treats `{Name}s`, `{Name}es` and a consonant-then-`y` → `ies` form as the collections of an entity. Against a spec declaring `Person` and `Ticket`, `allium check` reports nothing for either of these:

```
let total = People.count
for t in Ticketes where status = open:
```

`Ticketes` is accepted as the collection of `Ticket`. `People` is not recognised as the collection of `Person`, and is not reported as an unknown name either. Relationship cardinality is decided by the same function applied to the field's snake_case name and its last word; any other name is left undecided.

The TypeScript analyser depends on the `pluralize` package and has its own rule for relationship targets: a type name ending in `s`, other than `ss`, `us` or `is`, "looks plural" and draws a warning. An entity named `Series`, `Settings` or `News` used as a relationship target receives that warning.

The checker cannot validate a qualified collection such as `alias/Tickets`, because an imported module offers its declared names and the plural is not one of them. Three issues so far trace to this: juxt/allium #82, juxt/allium-tools #108 and #111. The v4 branch carries comments working around the same gap.

The pattern is widespread. Across the reference, skills and the tools' behaviour specs, there are about 29 `with` relationships whose cardinality comes from the name, and about 22 uses of a pluralised entity name as a collection. Every spec written in the current language inherits both rules.

## Design tensions

A relationship and an ordinary field are declared the same way, `name: Type ...`. Ordinary fields already state their cardinality in the type (`Candidate`, `Candidate?`, `Set<Skill>`, `List<Integer>`); relationships do not. Any change has to fit both forms of declaration.

The plural forms read naturally in English. `for user in Users` and `slots.count` read as prose, which matters in a language meant to be read by domain experts and language models as well as checked by tools.

Type names and entity collections are currently spelled differently, so a reader can always tell whether `User` means the type or `Users` means the instances. Anything that removes the plural spelling has to keep that distinction clear.

`.all(pred)` is already a built-in collection operation, so any form that also uses `all` has to avoid colliding with it.

Every existing v3 spec uses both rules. A change made within v3 must account for those specs, including relationships whose names the current rules cannot classify, where no mechanical rewrite can recover the intended cardinality.

The declaration syntax for ordered relationships is still open (see ALP-25). Whatever settles relationship cardinality will interact with it.

## Scope

This ALP is about the two places where the language reads meaning from English plural forms: relationship cardinality and the collection of all instances of an entity. It covers qualified references to entity collections across modules.

It is not about projections (`confirmed_slots: slots where ...`), whose collection type follows from their source, nor about the semantics of `Set`, `Sequence` and `List`, which ALP-25 settled. It is not about adding new cardinalities, such as "one or more", beyond what the language expresses today, although the committee may note where the question arises.

## Committee report

**Status**: adopt (after one refine cycle)
**Date**: 2026-12-07

### Summary

One item debated over two cycles. The panel agreed in the first cycle that the problem is real and that the language author's direction is right: cardinality belongs in the declared type, and an entity's name in value position should denote its instances. It returned a refine verdict because the candidate, as stated, would change the meaning of unchanged v3 text, gave variant names two meanings in value position, left the "at most one, else error" rule without a checkable denotation and did not say what fixes the position of an element in an ordered relationship. The refined proposal resolved the first three and moved the fourth out of scope. The second cycle reached consensus to adopt, with reservations recorded by the readability, rigour and creative advocates. No split.

### Item: ALP-30, meaning derived from English plural forms

#### The proposal

Two constructs take their meaning from whether a name is an English plural: relationship cardinality (`invitation` is at most one, `slots` is many) and the collection of all instances of an entity (`Users`). English plurals have no precise definition, the Rust checker and the TypeScript analyser approximate them differently and qualified collections such as `alias/Tickets` cannot be validated at all. The fix should give both constructs a meaning that does not depend on spelling.

---

### Cycle 1

#### Present

**Where the rough edge appears.** In `skills/allium/references/language-reference.md`: the naming convention for entity collections (line 105); Relationships, "the relationship name determines the cardinality" (lines 589 to 612); `with` and `where`, which uses `Users` and `Comments` (lines 1282 and 1285); Entity collections (lines 1290 to 1301); the top-level invariant examples over `Accounts`, `Interviews` and `Users` (lines 1313 to 1330); the module example `for admin in Users` (line 1647); validation rule 3, "valid entities (singular names)" (line 1911); validation rule 57 (line 2010); and the glossary entry for Entity Collection (line 2207). In `patterns.md`, about twenty `with` relationships (for example lines 51, 359, 1084, 1495, 2347 and 2348) and the collections `Comments` (line 2063) and `DomainModules` (lines 2802 to 2814). In `SKILL.md`, `Users` (line 172) and `Accounts` (line 273).

**Why it matters.** The patterns already use one form to mean two cardinalities. `notification_setting: NotificationSetting with user = this` (patterns.md line 1084) is navigated without a null check at lines 1176 to 1362, so its author means exactly one. `subscription: Subscription with organisation = this` (line 2347) is tested with `org.subscription = null` at line 2474, so its author means at most one. The language reference says both mean at most one. Two lines further down the same entity, `stripe_customer: stripe/Customer?` states its optionality in the type, as every ordinary field does.

**Candidate fix (the language author's).**

1. Relationship cardinality comes from the declared type, using the constructors ordinary fields already use. `invitation: Invitation with candidacy = this` means exactly one; `Invitation? with …` at most one; `Set<InterviewSlot> with …` many; `Sequence<InterviewSlot> with …` many and ordered, which would settle the open declaration syntax from ALP-25. The field name carries no meaning.
2. A type name used where a value is expected denotes all instances of that type: `for user in User where …`, `User.count`, `let open = Ticket where status = open`. This matches Alloy, where a signature denotes its set of atoms, and the in-progress v4 design (`every a : Account :: …`).
3. The change is made within v3. The plural forms keep parsing with a deprecation warning and a quick fix, and are removed in v4. Relationships the current classifier cannot place need the author to choose.

**Other options on the table.** Alloy-style multiplicity keywords (`lone`, `one`, `some`, `set`). An explicit population form such as `all User` (`User.all` is unavailable because it collides with `.all(pred)`). Doing nothing.

#### Responses

**Simplicity advocate.** Today a relationship and a field are declared the same way but only one of them states its cardinality; the candidate makes a relationship exactly a field plus a derivation predicate. It removes two heuristics and adds no keyword, which is the right ratio. Alloy's keywords would give `lone T` and `T?` the same meaning under different names, which is the defect this panel exists to prevent. `all User` is ceremony: a bare entity name has no meaning in value position today, so there is nothing to disambiguate.

**Machine reasoning advocate.** A model writing Allium today has to guess which plural the checker will accept, and it guesses `People`, which the checker silently ignores. Singular type names as populations are what models already know from ORMs (`User.count`, `User.where(...)` in ActiveRecord), so surprisal drops. My concern is that capitalised names already appear in value position with another meaning: discriminator tags (`node.kind = Branch`, reference line 322) and type names listed in `exposes` (line 1860). If `Branch` also denotes a population, one token has two meanings and the reader has to work out which from context.

**Composability advocate.** The type form makes cardinality orthogonal to derivation: `Set<T>` is stored, `Set<T> with p` is derived and the same holds for `T?`. Qualified populations fall out for free, because `alias/User` is a declared name in the imported module and the three open issues disappear. I want two things stated: what `List<T> with p` means, since `List` and `Sequence` are both ordered, and that the population form works in every value position (rule bodies, `let`, invariants, surfaces) rather than only after `for … in`.

**Readability advocate.** `for user in Users where …` is a sentence a product owner reads without stopping. `for user in User where …` reads like a typo, and `Set<InterviewSlot>` is more technical than the name `slots` that carried the meaning before. The tension the ALP names is real: today a reader can tell the type from its instances at a glance. I would rather keep a plural spelling that is declared, not guessed.

**Rigour advocate.** I need the denotation, before and after. Today a singular-named relationship denotes `T?`, a plural-named one `Set<T>` and an undecided name nothing. Under the candidate, the text `invitation: Invitation with candidacy = this` moves from "at most one" to "exactly one", and `slots: InterviewSlot with candidacy = this` moves from a collection to a single entity. Both changes happen inside v3, where the version marker does not change, and that is not acceptable. Separately, "if multiple entities match, the checker should report it" (line 609) cannot be decided statically in general and needs restating as something a tool can check. And `Sequence<T> with p` selects its members from the whole population by a predicate: nothing says what fixes their order.

**Domain modelling advocate.** Exactly one and at most one are different domain facts, and the patterns show authors already mean both (`notification_setting` and `subscription`). Giving each its own spelling is a gain for the ubiquitous language: "an organisation may have a subscription" and "a user has settings" now read differently in the spec. Exactly one has an aggregate consequence: the part is created with the whole, and the spec should say so. One worry: `SlotConfirmation where slot = slot` in a rule resembles the "queries in rules" anti-pattern (line 2088), and a friendlier population form may invite it.

**Developer experience advocate.** On day one, `slots: Set<InterviewSlot> with candidacy = this` explains itself, and `invitation.count` becomes an ordinary type error that points at the declaration rather than at a spelling rule. The migration is where users will feel this. Every deprecation needs a quick fix that does the right thing in one keystroke, and the undecided names need an obvious choice, not a silent default. Typos such as `People` should become reported errors instead of passing unseen.

**Creative advocate.** One alternative removes the heuristic and keeps the prose: let an entity declare its collection name, as in `entity Person (People)`. Looking further ahead, the type form leaves room for cardinalities the language cannot yet express, such as one or more, and for relationships whose presence depends on lifecycle state, as `when` does for fields. On the population, the candidate is the bolder move and the right one, since v4 already treats a type name as its set of instances.

**Backward compatibility advocate.** About 29 relationships and 22 collection references in our own corpus, plus every user spec written in v3. Rewriting classified names is mechanical, but two things block the candidate as written. The meaning of bare `T with` changes underneath existing specs, and the undecided names cannot be rewritten at all. The two tools classify differently too, so "the current heuristic" is not one thing.

#### Rebuttals

**Simplicity advocate to creative advocate.** A declared plural is a second name for the same concept. Either every entity carries one, which is ceremony on every declaration, or undeclared plurals fall back to a guess, which brings the heuristic back. It also leaves `alias/People` depending on the imported module having chosen to declare it.

**Machine reasoning advocate to readability advocate.** The language already spells populations in the singular in two places: `identified_by: User where role = admin` (line 1700) and `context assignment: SlotConfirmation where interviewer = viewer` (line 1816). Today the same idea is written `Comments where …` in a surface `let` and `Comment where …` in a surface `context`, sometimes in the same surface. The plural is the inconsistency, not the singular.

**Composability advocate to machine reasoning advocate.** The ambiguity goes away if meaning in value position depends on what a name is declared as, not on where it sits. An entity name denotes its instances. A variant name denotes its discriminator tag, as today, so `node.kind = Branch` is unchanged, and the instances of a variant are written `Node where kind = Branch`. Enum, value type, actor and contract names are not values. That is a lookup, the same one the checker already does to tell an enum literal from a binding.

**Rigour advocate to backward compatibility advocate.** Here is a path that changes no meaning within v3. The explicit forms `T?`, `Set<T>` and `Sequence<T>` become available now. Bare `T with` keeps its name-derived meaning in v3 and draws a deprecation warning whose quick fix makes the meaning explicit. Bare `T with` takes the meaning "exactly one" only in v4, where the version marker announces the change and the migration has already removed every bare form. Until then, a v3 author can state exactly one with an entity invariant, `invariant HasSettings { notification_setting != null }`.

**Domain modelling advocate to rigour advocate.** On ordered relationships, the obvious answer, that position is the order in which elements came to satisfy the predicate, is wrong for the main use case: workflow steps and form fields get reordered. Settling the spelling here is useful. Settling the order source here would lock in a semantics we would have to undo.

**Developer experience advocate to backward compatibility advocate.** For undecided names: no automatic rewrite, a warning with two quick fixes (`T?` and `Set<T>`), and the checker keeps its current behaviour for that field until the author chooses. Use one classifier, the CLI's, for the whole migration. Where the language server's `pluralize` result disagrees, treat the name as undecided. The classifier ships once, for the migration, and is deleted in v4.

**Readability advocate to machine reasoning advocate.** The `context` and `identified_by` precedent is fair, and I accept that a declared plural costs more than it saves. `for user in User where …` still reads worse than what it replaces. I will not block on it, but I will record it if the panel adopts.

**Creative advocate to simplicity advocate.** Accepted. I withdraw declared plurals. One or more and state-dependent presence stay as notes for later, not proposals.

**Backward compatibility advocate to rigour advocate.** The v3/v4 split answers my main objection: no unchanged v3 text changes meaning, and the one tightening arrives with a version marker. I need to see the full migration table before I agree to adopt.

#### Synthesis

The direction has the panel's support: cardinality in the type, the field name inert, an entity name in value position denoting its instances. Alloy keywords were rejected as a second vocabulary for `T?` and `Set<T>`, `all User` as ceremony that sits next to `.all(pred)` and declared plurals as two names for one concept. Doing nothing was not defended by anyone. The resolved concerns are: meaning preservation within v3 (bare `T with` keeps its old meaning in v3 and takes "exactly one" in v4), variant names (value-position meaning depends on declaration kind) and the migration of undecided names (a warning with two quick fixes and no rewrite). Still open: a checkable restatement of "at most one, else error", the meaning of exactly one at creation and removal, the status of `List<T> with`, projection typing, `exposes` and the order source for `Sequence<T> with`.

#### Verdict: refine

The next cycle must state: (1) the denotation of each relationship form and what the tools check; (2) the value-position rule by declaration kind, including qualified names, `exposes` and `.created`; (3) projection typing; (4) the full migration table for v3 and v4; (5) what happens to `Sequence<T> with` and `List<T> with`.

---

### Cycle 2

#### Present

The refined proposal.

**1. Relationship forms and their denotations.** A relationship is `name: R with p`, where `p` references `this` and `R` is one of four forms over an entity or variant type `T`. For each instance `e` of the enclosing entity, let `M(e)` be the set of `t` in `T` for which `p` holds with `this = e`.

| Declared type | Value of `e.name` | Constraint on every reachable state |
|---|---|---|
| `T` | the single element of `M(e)` | `M(e)` has exactly one element |
| `T?` | the single element of `M(e)`, or `null` | `M(e)` has at most one element |
| `Set<T>` | `M(e)` | none |
| `Sequence<T>` | reserved (see point 6) | |

The field name carries no meaning. `List<T> with p` is an error whose quick fix offers `Sequence<T>`: `List<T>` remains the declared ordered field type, as ALP-25 decided.

**2. What the tools check.** The cardinality of a `T` or `T?` relationship is an implied invariant of the enclosing entity, checked wherever invariants are checked (property-based tests, the refuter, trace validation). It replaces "if multiple entities match a singular relationship, the specification is in error and the checker should report it" (line 609). Statically, the checker reports what it can establish:
- *Creation obligation (`T` only).* A rule that creates the enclosing entity must, in the same `ensures` block, create the related entity or set an existing one's back-reference. Chained rules are not atomic (line 835), so establishing the target in a chained rule leaves a reachable state with none; such relationships are `T?`.
- *Removal obligation (`T` only).* A rule that removes the related entity must remove the enclosing one or establish a replacement in the same block.
- *Duplicate creation (`T` and `T?`).* The existing warning about rules that create an entity for a parent without guarding against its existence (line 2039) applies.
- *Navigation.* Navigating through a `T?` relationship gets exactly the treatment the checker gives a `T?` field, no more and no less.

**3. Type names in value position.** What a capitalised name means in value position depends only on what it is declared as.
- An entity name, internal or external, local or qualified (`alias/User`), denotes the set of all its instances, of type `Set<T>`. Every built-in applies: `User.count`, `User.any(u => …)`, `User.all(u => …)`, `u in User`, `User where …`, `for u in User: …`. Navigation is navigation over a collection, so `User.email` has type `Set<String>` and type checking catches its use where a scalar is expected.
- A variant name denotes its discriminator tag, as today. The instances of a variant are written `Node where kind = Branch`, and a discriminator test in `where` narrows the binding exactly as the same test does in `requires`.
- Named enum, value type, actor, contract, surface and rule names are not values. Using one in value position is an error.
- Type positions are unchanged: `binding: T` in triggers, `given`, `facing` and `context`; type arguments; `T.created(...)`, which is creation and not a collection method; join lookups `T{…}`; `default T name`.
- In `exposes`, a bare value type or enum name continues to name a type (validation rule 29). A bare entity name in `exposes` is a value and denotes its instances. The migration flags any existing occurrence for review, since its meaning was not defined before.
- A declared name always takes precedence over a derived plural. If a spec declares both `Result` and `Results`, `Results` is the entity and the checker warns that the old plural reading is shadowed.

**4. Projection typing.** A `where` projection has the collection type of its source with the same element type: `Set<T>` from `Set<T>` or from an entity's instances, `Sequence<T>` from `Sequence<T>`. `-> field` produces the same collection kind over the field's type, excluding nulls (unchanged). `where` on a single-valued source (`T` or `T?`) is a type error. Projection types are inferred and never declared.

**5. Migration.**

| Form | v3 (now) | v4 |
|---|---|---|
| `T?`, `Set<T>` with `with` | available | available |
| bare `T with`, name classified singular | old meaning (at most one); deprecation warning; quick fix writes `T?` | means exactly one |
| bare `T with`, name classified plural | old meaning (collection); deprecation warning; quick fix writes `Set<T>` | means exactly one |
| bare `T with`, name undecided or tools disagree | current behaviour; warning; two quick fixes, no default | means exactly one |
| `Users` resolving to a declared `User` | accepted; deprecation warning; quick fix writes `User` | unknown name |
| `People` and other unresolved plurals | warning: unknown name, with a suggestion | unknown name |

The CLI's classifier is the only classifier, used only to drive these warnings and quick fixes, and deleted in v4. The language server takes the CLI's answer and drops its `pluralize` dependency and its "looks plural" warning on relationship targets. The v3-to-v4 migration rewrites any remaining bare `T with` using its v3 meaning before upgrading the version marker, so no spec reaches v4 with a bare form it did not choose. Where an entity invariant already asserts `name != null` on a `T?` relationship, the migration offers to tighten it to `T` and drop the invariant.

**6. Ordered relationships.** `Sequence<T> with p` is adopted as the spelling of an ordered relationship. What fixes each element's position is not settled here. Until the ordered-relationships follow-up defines it, the checker parses the form and reports that ordered relationships are not yet available.

#### Responses

**Simplicity advocate.** Four forms, each already in the language, each meaning what it means on an ordinary field. The value-position rule is one lookup. Nothing was added that does not remove a source of confusion. No objection.

**Machine reasoning advocate.** A name's meaning now follows from its declaration and nothing else, and the field name is inert. A model has no spelling rule left to memorise. The variant rule keeps `kind = Branch` exactly as models already write it. No objection.

**Composability advocate.** Relationships and fields now share one type grammar. Populations compose with every built-in and with qualification, and projection typing is a single rule over the source type. The variant asymmetry, where a relationship can target `Branch` but a value cannot name its instances, is acceptable: `Node where kind = Branch` says the same thing without giving one token two meanings. No objection.

**Readability advocate.** `organisation may have a subscription` and `user has settings` now read differently, which is a real gain for a product owner. The other side is that `for user in User where …` and `for account in Account:` read less naturally than the plural, and `Set<InterviewSlot>` is a programmer's word. I accept the trade but record a reservation. The reference should lead with the `where` forms (`Ticket where status = open`), which read well, rather than with bare iteration.

**Rigour advocate.** Each form now has a denotation, cardinality is a constraint on reachable states with a stated place where it is checked, and no unchanged v3 text changes meaning. The creation and removal obligations are sound consequences of the denotation, not extra rules. I record a reservation on point 6: the language will carry a spelling without a semantics until the follow-up lands, and that follow-up should not drift the way ALP-25's syntax did.

**Domain modelling advocate.** The creation obligation is the aggregate rule I asked for: the part is created with the whole, or the relationship is optional. On queries in rules, nothing new becomes expressible, since `Users where …` already worked. The anti-pattern note should say to prefer a relationship when the predicate is a structural link. No objection.

**Developer experience advocate.** Every deprecation has a one-keystroke fix, and the undecided case asks rather than guesses. `People` stops passing silently. The errors that matter: `invitation.count` on a `T?` relationship should name the declaration and offer `Set<T>`, and a failed creation obligation should name the rule and the missing target. No objection.

**Creative advocate.** The design leaves room for one-or-more and for state-dependent presence (`T when status = …` on a relationship) without consuming syntax they would need. My reservation is that exactly one, the most useful new form, is not writable as a type until v4. The invariant bridge works, but it is the long way round.

**Backward compatibility advocate.** The migration table answers my question. Classified names rewrite mechanically, undecided names surface as warnings without breaking anything, and the only tightening arrives with a version marker. No objection.

#### Rebuttals

**Rigour advocate to creative advocate.** Exactly one cannot arrive earlier without giving the same v3 text two meanings, which is the one thing a version must not do. The invariant bridge states it in v3 precisely, and the migration turns it into the type automatically.

**Creative advocate to rigour advocate.** Agreed. The reservation stands as a note on sequencing, not an objection.

**Simplicity advocate to readability advocate.** The `where` forms already carry most uses, and bare iteration over every instance is mostly confined to invariants, where `for account in Account:` matches how v4 will write it. Leading with `where` in the reference is a documentation change, and the panel should make it.

**Readability advocate to simplicity advocate.** Accepted as documentation. The reservation remains, as a record that this costs some prose.

#### Synthesis

All five requirements from the cycle 1 verdict are met. Each relationship form has a denotation and a stated place where it is checked. Meaning in value position follows from declaration kind, which settles variants, qualified names, `exposes` and `.created`. Projection typing is one rule. The migration changes no meaning within v3 and removes the classifier in v4. `Sequence<T> with` is fixed as the spelling, with the order source deferred. Three reservations remain, each accepted by its holder as a trade-off: readability (populations spelled in the singular), rigour (a reserved spelling without semantics) and creative (exactly one reaches the type system only in v4).

#### Verdict: adopt

---

### Key tensions across both cycles

- **Meaning of bare `T with`** (rigour and backward compatibility against the candidate as stated). Resolved by deferring the new meaning to v4.
- **Variant names in value position** (machine reasoning against composability's first framing). Resolved by the declaration-kind rule.
- **Natural plurals against a precise population** (readability against machine reasoning and simplicity). Resolved with a reservation.
- **Ordered relationships** (rigour against domain modelling on what fixes position). The spelling is settled and the order source deferred.

### What to change

**`skills/allium/references/language-reference.md`**

Relationships (lines 589 to 612). Replace "Always use singular entity names; the relationship name indicates plurality" and the singular/plural list with the four forms, the table from point 1 and the creation, removal and duplicate checks.

```
-- Before
invitation: Invitation with candidacy = this
slots: InterviewSlot with candidacy = this

-- After
invitation: Invitation? with candidacy = this        -- at most one
setting: NotificationSetting with user = this         -- exactly one (v4; v3 uses ? plus an invariant)
slots: Set<InterviewSlot> with candidacy = this       -- any number
```

Internal entities example (lines 241 to 243) and `with` and `where` (lines 1262 to 1285): update to the typed forms. Replace `Users` and `Comments` with `User` and `Comment`.

Entity collections (lines 1290 to 1301). Rename to "All instances of an entity" and state point 3.

```
-- Before
for user in Users where notification_setting.digest_enabled:
let comments = Comments where parent = parent and status = active
for t in alias/Tickets where status = open:          -- cannot be validated

-- After
for user in User where notification_setting.digest_enabled:
let comments = Comment where parent = parent and status = active
for t in alias/Ticket where status = open:           -- resolves against the import
```

Projections (lines 614 to 631): add the typing rule from point 4. Sum types (lines 308 to 340): add `Node where kind = Branch` and note that a discriminator test in `where` narrows the binding. Field types (lines 356 to 360): note that `Sequence<T>` is written only in a relationship declaration. Invariant examples (lines 1313 to 1330 and line 1388), module example (line 1647): use the singular. Naming conventions (line 105): delete the entity collections bullet. Validation rule 3 (line 1911): "A relationship's declared type is `T`, `T?`, `Set<T>` or `Sequence<T>` over an entity or variant `T`; `List<T>` is not a relationship type." Add rules for the value-position lookup, the implied cardinality invariant and the creation and removal obligations; reword rule 57 to "names in value position must resolve to declared entities". Add warnings for the v3 deprecations. Anti-patterns, "Queries in rules" (line 2088): prefer a relationship when the predicate is a structural link. Glossary: replace Entity Collection (line 2207); update Relationship (line 2186) and Sequence (line 2188).

**`skills/allium/references/patterns.md`.** Rewrite every `with` relationship with its explicit type. `notification_setting` (line 1084) becomes `NotificationSetting? with` in v3 with an invariant, since its rules already assume presence. `subscription` (line 2347) becomes `Subscription? with`. `usage` (line 1495) becomes `WorkspaceUsage? with`. Replace `Comments` (line 2063) and `DomainModules` (lines 2802 to 2814).

**`skills/allium/SKILL.md`.** Lines 172 and 273 use the singular. Add the relationship forms to the entity summary.

**Skills (`tend`, `distill`, `elicit`, `propagate`).** Generate typed relationships. When migrating an undecided name, inspect how the spec uses it and ask the author; never choose silently. `propagate` reads cardinality from the type and generates the implied invariant tests.

**allium-tools.** The Rust checker: typed relationships, the value-position lookup, the deprecation warnings and quick fixes, and the classifier confined to migration. The TypeScript language server: drop `pluralize` and the "looks plural" warning, and take classification from the CLI. Close juxt/allium #82 and juxt/allium-tools #108 and #111. Remove the v4 branch workarounds for qualified collections (`crates/allium-parser/src/analysis.rs`, the `alias/Things` handling).

### Reservations

- **Readability advocate.** Spelling every population in the singular (`for user in User`) costs some natural prose, and `Set<InterviewSlot>` is more technical than `slots`. Accepted as the price of a precise meaning. The reference should lead with `where` forms.
- **Rigour advocate.** `Sequence<T> with` is a spelling without a semantics until the ordered-relationships follow-up defines what fixes position. That follow-up should be prioritised.
- **Creative advocate.** Exactly one, the form with the most domain value, is writable as a type only from v4. In v3 it needs an invariant.

### Deferred items

- **Order source for ordered relationships.** `Sequence<T> with` is reserved. A follow-up ALP must define what fixes position, and the panel notes that "order of joining" does not fit reorderable sequences.
- **One-or-more cardinality.** The ALP raised it and the panel noted it. It has no type spelling today and none was proposed.
- **State-dependent relationship presence.** For example, exactly one invitation while a candidacy is `invited`. The type form composes with a future `when` on relationships. Not proposed.
- **Populations of variants, actors and enums.** `for b in Branch`, `for a in Admin` and `for r in Recommendation` are errors under this ALP. Each would be a new feature.

## Language author's amendments

The verdict is adopted with two amendments. This ALP fixes pluralisation, and it reserves nothing that is not useful now.

**No ordered-relationship spelling.** Point 6 is withdrawn. `Sequence<T> with p` is not reserved, and the row for `Sequence<T>` in point 1 is dropped. The relationship types are `T?` and `Set<T>`; any other declared type on a `with` relationship, including `Sequence<T>` and `List<T>`, is an error, as it is today. Ordered relationships remain where ALP-25 left them. The rigour advocate's reservation on point 6 falls away with it.

**No v3 commitment about bare `T with`.** In v3, bare `T with` keeps its name-derived meaning and draws the deprecation warning and quick fixes in point 5. What a bare `T with`, or any exactly-one relationship, means in v4 is a matter for v4. The v4 column of point 5 for bare forms, and the creation and removal obligations in point 2, which apply only to an exactly-one relationship, are not adopted here. The implied at-most-one invariant for `T?` stands. The creative advocate's reservation is noted for v4.
