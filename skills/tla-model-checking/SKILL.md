---
name: tla-model-checking
description: Use when verifying TS/React state logic with TLA tools.
version: 1.0.0
author: Hermes Agent
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [tla, tla-plus, tlc, model-checking, formal-verification, typescript, react, useSyncExternalStore]
    related_skills: [systematic-debugging, spike]
---

# TLA model checking for TS/React state logic

## When to Use

- User asks what TLA+/tla-ts/react-tla is, or asks about a react-tla explainer or ruling.
- User wants to add TLA tooling to a JS/TS repo or verify a state machine / concurrency invariant.
- User asks whether a bounded-model counterexample means their code is actually buggy.

Covers `tla-ts` (`npm i tla`), `react-tla` (`@0no-co/react-tla`), and how to explain TLA+ to a frontend engineer.

## What the tools actually are

- **TLA+** — specification language + model checker (TLC). You describe state variables, actions (state transitions) and invariants; the checker explores *all reachable states* within bounds and reports the first invariant violation with a step trace.
- **tla-ts** (`tla`) — transpiles a bounded **TypeScript subset** into TLA+ and model-checks it with a TypeScript reimplementation of TLC. You write a model file (`.ts` or `[name].tla.ts`); it does **not** check arbitrary existing project code.
- **react-tla** (`@0no-co/react-tla`) — research-grade checker for React's own behaviour contracts (pinned React 19.3.1, sibling React 19.3.1, TypeScript `^6.0.3` peers, everystate engine). Primarily a **lookup/inspection tool** (`find`, `explain`), not a dependency to add to an app repo.

## Procedure: add tla-ts to a repo

1. **Find TLA-ready targets first.** Grep for module-level `let` state + exported functions that mutate it in one self-contained file. In React/zustand repos expect none (state lives in store objects, actions are async, code imports siblings) → plan to write separate bounded models instead of checking existing code in place.
2. **Wire the tooling:** add `tla` as a root devDependency and a root script such as `"verify:tla": "tla verify/*.tla.ts"`; keep models in `verify/` with a README stating bounds and intent.
3. **Write the model** (grammar + bounds in `references/tla-ts-model-syntax.md`): top-level `let` = state, exported mutating function = action, exported 0-arg boolean = invariant, exported non-boolean = check.
4. **Run** `npx tla verify/model.tla.ts`: exit `0` = all exported invariants held, `12` = invariant violated (prints the state trace and writes `Program_TTrace_<n>.tla`). `-frame` prints the generated TLA+ `Next` definition.
5. **On a violation, check reachability before calling it a bug.** The model is a hand-written abstraction; a store-level violation may be masked by UI logic (e.g. `onBlur` commits before a delete button click). Report as "store-contract violation / latent", never as a proven user-facing bug without tracing the real entry points.

## Procedure: react-tla lookups

- `npx @0no-co/react-tla find` lists areas; narrow with `find <query> --area <id>`.
- `explain <key>` reads the local record; `--walk` shows the evidence path, `--reverse` incoming links, `--json` machine-readable.
- Valid keys: React API name (`useState`), contract operator (`Module#Operator`), model property (`Module#Property`), ruling ID (`R-NNN`), rule ID (`NNNN#bN`).
- Explainers live in `llp/NNNN-*.explainer.md` and share a shape: `B1..Bn` = invariants/behaviour, boundary contract, rulings, verification table (bounds + distinct states).
- Rulings API: `listRulings({ category, status })`; categories include `REACT-BUG`, `UPSTREAM-BUG`, `FIXED-ON-PIN`, `MODEL-CORRECTION`, `CALLER-CONTRACT-BREACH`.
- Read-only usage of the repo docs: fetching raw GitHub `llp/*.md` pages with web_extract works and returns the full explainer text.

## Pitfalls

- **A passing run proves only the exported invariants under the model's finite bounds.** State the bounds when reporting (values, array lengths, step depth); do not imply unbounded proof.
- **Never claim existing code is verified or buggy because a model passed/failed** — the model is a rewrite; duplicated logic drifts from the implementation. Note the drift risk.
- Check peer conflicts before adding react-tla to a repo: it wants an exact React 19.3.1 pin and TypeScript `^6.0.3`, which fights toolchains on TypeScript 7 (e.g. `tsrs`) or `^19.3.0` ranges. Prefer `npx`.
- tla-ts has no way to raise `number`/`string`/array bounds via flags: `number` only ranges `-3..3`, `string` only `"", "a", "b"`, arrays up to length 3. Express other values as literal unions.
- Async functions return a promise, so tla-ts classifies them as **checks, not actions** — do not try to model async I/O flows; model only the synchronous state machine underneath.
- For a standalone scratch dir with a default `package.json`, set `"type": "module"` or the CLI fails importing the `.ts` with `SyntaxError: Unexpected token 'export'`.
- When explaining TLA+/react-tla to this user (frontend engineer), strip raw TLA+ jargon (`owed`, `drain`, `stutter`, `publication`) into store/subscriber/re-render terms with one concrete metaphor. Present "what is proven" as a short plain-language list per invariant, and keep counterexamples concrete (which action sequence breaks which condition).
- When asked "is this code actually buggy?", answer in three buckets: normal use is fine / narrow timing window or bounded-state counterexample / transient and self-healing. Do not flatten these into a yes/no.

## References

- `references/tla-ts-model-syntax.md` — model grammar, allowed types and their finite value sets, CLI flags/exit codes, worked examples.
