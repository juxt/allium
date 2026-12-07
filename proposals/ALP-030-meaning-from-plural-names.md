# ALP-30: Meaning derived from English plural forms

**Status**: proposed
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
