---
name: functional-domain-modeling
description: Use when making invalid TS store states unrepresentable.
version: 1.0.0
author: Hermes Agent
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [typescript, react, domain-modeling, discriminated-union, branded-types, pure-functions, valibot, knip, tla]
    related_skills: [tla-model-checking, test-driven-development]
---

# Functional Domain Modeling (TypeScript)

## When to Use

- Refactoring a TS/React store (i-state, zustand, Redux) or domain module so invalid
  states become impossible to represent.
- Parallel nullable fields, or plain `string`/`number` used for meaning-distinct values,
  are letting bad states pass typecheck.
- User references "関数型ドメインモデリング" / "Domain Modeling Made Functional" /
  "codebase as single source of truth".

Refactor a TS/React store (i-state, zustand, Redux) or domain module so that **illegal
states cannot be written** — the compiler, and any coding agent, rejects them. This is the
"codebase as single source of truth" technique: business rules live in types and pure
functions, not in conditionals scattered through the code.

## The four pillars (apply all four, not one)

1. **Meaning-distinct values get distinct types** — brand plain `string`/`number` values
   (`DisposalSiteId` vs `WasteCategoryId`, sanitized-vs-raw cell value).
2. **State that is really a state machine becomes a discriminated union** — parallel
   `x: T | null` fields are usually fragments of ONE state machine; collapse them.
3. **State transitions are pure functions** — take `(state, ...input)` and return a new
   state. No `dispatch`, DOM, file I/O, `Date.now()`, or network.
4. **Side effects live only at the boundary** — the action/service layer does file/DOM/
   network/clock; the domain layer is a dependency-free leaf.

## Procedure

1. **Find the fake-parallel fields.** E.g. `selectedCell` / `editingCell` / `editValue`
   are one machine. Collapse to:
   `type EditState = { kind: 'idle' } | { kind: 'selected'; cell: P } | { kind: 'editing'; cell: P; draft: string }`.
2. **Preserve the public API.** Keep the old field names as *derived* selectors with the
   SAME name and return type (`selectedCell = edit.kind === 'idle' ? null : edit.cell`),
   so UI consumers change not at all. The selectors live in `stores/<name>/queries.ts`
   (store layer), NOT in domain — they operate on the full store state (`CsvSpreadsheetState`),
   which includes non-domain fields (`rows`, `fileName`). Domain-only read helpers
   (`selectedCell(edit: EditState)`) can optionally live in domain, but the store-level
   projections stay in the store.
3. **Extract pure transitions** into a domain-object subfolder that OWNS its own types:
   `domains/<feature>/{types.ts, reducer.ts, selectors.ts, index.ts}`. Bundle them as ONE
   exported `reducer` object (`reducer.selectCell(...)`, `reducer.commitEdit(...)`), not a
   dozen named exports — actions then import one symbol. Each method is `(rows, current) => next`
   with no deps beyond the co-located types. The store imports FROM the domain, never the
   reverse (see type-cycle pitfall).
4. **Brand the smart constructor's output.** `serializeCell` returns `CsvSafeValue`; make
   the downstream consumer (`rowsToCsv(rows: CsvSafeValue[][])`) require the brand so the
   un-sanitized path is a type error.
5. **Boundary validation with valibot `safeParse`.** It already returns the Result union
   `{ success: true; output } | { success: false; issues }` — use it as `Result<T, E>`.
   See `references/valibot-vs-neverthrow.md` for when to reach for neverthrow instead.
6. **Update the co-located `*.tla.ts` model** to mirror the new state and run
   `pnpm verify:tla`. The model is a hand-written mirror; stale it and you verify dead code.

## Pitfalls

- **valibot: `v.check` still runs after `v.minLength` rejected the input.** A `pipe` with
  `minLength(1)` then `check(rows => rows[0].length === ...)` throws on empty input
  (`rows[0]` is `undefined`). Guard with `rows[0]?.length ?? 0`. `check`'s requirement is
  invoked regardless of earlier failures.
- **knip "unused exports": a schema used only in-file gets flagged.** Keep the schema a
  private `const` and export only the entry function, not the schema and not one-off
  helper brand types. Test files are entry points, so test-only imports count as used.
- **A no-op transition must not dispatch.** If the pure function returns the same state
  for a no-op (e.g. `commitEdit` when not editing), the *action* still needs an early
  return on the discriminant, or a `expect(dispatch).not.toHaveBeenCalled()` test fails.
- **`as` casts are legitimate ONLY inside the smart constructor** (the type is erased at
  runtime). Ban them elsewhere via lint so agents can't sneak past the brand.
- **Types must live in the domain, not the store.** If `domains/<feature>.ts` imports
  `EditState` etc. from `stores/<name>/type.ts`, you've created a store↔domain type cycle.
  Move the state/entity types INTO `domains/<feature>/types.ts` and have the store import
  them. Dependency is one-way: `stores → domains (leaf)`. The cycle is type-only (no
  runtime loop) but still an architectural smell and confuses agents.
- **Group by domain object, not by file purpose.** `schema.ts` (boundary-in: parse/validate)
  and `serialize.ts` (boundary-out: sanitize/emit) for the same format are ONE domain — put
  both under `domains/<format>/{types,schema,serialize,index}.ts`, not as flat
  `csvSchema.ts` / `serializeCell.ts` siblings. Mirror the repo's existing
  `domains/models/<name>/{types,scheme,model}.ts` convention.
- **Name the write side `reducer.ts`, not `model.ts`.** In a CQRS-style store (i-state
  queries/actions), `model` is already a *read/view* concept: "validated entity + derived
  getters" (`@utils/core/model/createModelFactory`, cf. GeminiEmbedding). Pure
  state-transition functions are the *command/write* side — call them `reducer` (or
  `transitions`). It is correct and expected to have a read model (queries) *and* a write
  reducer; that asymmetry is the point of CQRS, not a duplication.
- **`CsvSpreadsheetState` (store shape) does NOT belong in the domain.** It wraps
  domain types (`EditState`) with store-level fields (`rows`, `fileName`). Keep it in
  `stores/<name>/type.ts` and have the store import domain types. Domain owns
  `EditState` + `CellPosition`; store owns `CsvSpreadsheetState`. Dependency is always
  `store → domain`, never `domain → store`. Selectors operating on the full store state
  are store-layer code, not domain leakage.
- **No barrel exports.** Don't add `domains/<feature>/index.ts` with `export * from './reducer'`.
  Import direct file paths (`../../domains/spreadsheet/reducer`, `../../domains/csv/serialize`)
  so the dependency graph is explicit and depcruise/knip see the real edges.
- **Enforce the boundary mechanically** via `dependency-cruiser` (`.dependency-cruiser.cjs`):
  add rules forbidding `domains/` from importing the same feature's `stores/services/hooks/ui/...`
  (so only `store → domain` is legal) and from importing `@utils/modules` / `react`. Domains may
  depend only on `@utils/core` (+ `valibot`) and sibling domain files. Verify a violation
  actually fires (temp file → depcruise → confirm rule name) before shipping.
- **Write tabs, not spaces.** The repo's pre-commit hook runs `oxfmt --write` and silently
  reformats staged files; mismatched indentation surfaces as a noisy reformat in the diff.

## Verify before committing

`pnpm typecheck` && `pnpm lint` && `pnpm test` and `pnpm verify:tla` all green. Confirm
no NEW lint/depcruise/knip violations are introduced (existing baseline warnings are not
yours to fix in the same PR).
