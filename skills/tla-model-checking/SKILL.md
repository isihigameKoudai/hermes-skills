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
2. **Wire the tooling:** add `tla` as a root devDependency plus a discovery script that runs every `*.tla.ts` (copy `templates/verify-tla.mjs` into `script/` and point `"verify:tla"` at it). **Co-locate models with their target, like a test/spec file** — a store's model lives in the store's directory, a util's model in the util's directory, named `<thing>.tla.ts`; do NOT invent a separate `verify/` dir. Tool-level docs (bounds, react-tla usage, current run result) go in a `doc/` file, not a per-model README. Add `Program_TTrace_*` to `.gitignore` — tla writes `Program_TTrace_<n>.tla/.bin` next to the model. On a pnpm repo, check `pnpm-workspace.yaml` for `minimumReleaseAge` / `minimumReleaseAgeStrict` first: fresh packages (tla, react-tla, tla-ts, everystate are all days-old) are rejected with `ERR_PNPM_NO_MATURE_MATCHING_VERSION` — either wait out the maturity window (the user's default) or list them under `minimumReleaseAgeExclude` and call out that you relaxed the supply-chain window. If a model documents an unresolved finding its check exits 12: say so in the docs (expected-red) and confirm with the user whether to fix the code or keep the finding visible.
3. **Write the model** (grammar + bounds in `references/tla-ts-model-syntax.md`): top-level `let` = state, exported mutating function = action, exported 0-arg boolean = invariant, exported non-boolean = check.
4. **Run** `npx tla <model>.tla.ts` (or `pnpm verify:tla` once the discovery script is wired — it exits nonzero like a failing test on any violation): exit `0` = all exported invariants held, `12` = invariant violated (prints the state trace and writes `Program_TTrace_<n>.tla`). `-frame` prints the generated TLA+ `Next` definition.
5. **On a violation, check reachability before calling it a bug.** The model is a hand-written abstraction; a store-level violation may be masked by UI logic (e.g. `onBlur` commits before a delete button click). Report as "store-contract violation / latent", never as a proven user-facing bug without tracing the real entry points.
6. **When the user says fix it, expect a chain of violations — TLC reports ONE counterexample per run.** Fix the flagged invariant, re-run, and the next invariant surfaces a different trace (e.g. `deleteRow` left `editingCell` out of bounds → fix it → `selectCell` then accepts an out-of-bounds position → fix that too). Loop fix→re-run until exit `0`; do not assume one fix clears all invariants.
7. **Mirror every fix into BOTH the implementation AND the co-located `.tla.ts` model in the same commit.** The model is a hand-written transcript of the state machine (delete/select/edit actions), so an invariant fix only holds if the model's action description matches the new implementation behavior. Also read the repo's `doc/` note for a fix the author already knew about — it often names the exact action (e.g. "clear `editingCell` in `deleteRow`") and whether UI `onBlur` makes the path unreachable in practice.

## Procedure: react-tla lookups

- `npx @0no-co/react-tla find` lists areas; narrow with `find <query> --area <id>`.
- `explain <key>` reads the local record; `--walk` shows the evidence path, `--reverse` incoming links, `--json` machine-readable.
- Valid keys: React API name (`useState`), contract operator (`Module#Operator`), model property (`Module#Property`), ruling ID (`R-NNN`), rule ID (`NNNN#bN`).
- Explainers live in `llp/NNNN-*.explainer.md` and share a shape: `B1..Bn` = invariants/behaviour, boundary contract, rulings, verification table (bounds + distinct states).
- Rulings API: `listRulings({ category, status })`; categories include `REACT-BUG`, `UPSTREAM-BUG`, `FIXED-ON-PIN`, `MODEL-CORRECTION`, `CALLER-CONTRACT-BREACH`.
- Read-only usage of the repo docs: fetching raw GitHub `llp/*.md` pages with web_extract works and returns the full explainer text.

## Procedure: install react-tla into a repo

1. Check versions first: `npm view @0no-co/react-tla@<ver> peerDependencies dependencies` — peers are exact `react@19.3.1`, `react-dom@19.3.1` and `typescript@^6.0.3`. A repo on TypeScript 7 (e.g. `tsrs`) keeps an unmet-peer warning; `find`/`explain` lookups still work, only model-generation commands need the TS peer.
2. `pnpm add -D -w tla@^0.0.24 @0no-co/react-tla@^0.0.1` at the workspace root, alongside tla-ts (handle `minimumReleaseAgeExclude` first).
3. pnpm ≥12 blocks packages that ship agent skills until approved: run `pnpm approve @0no-co/react-tla`. That writes `permissions: {'@0no-co/react-tla': {skills: true}}` to `pnpm-workspace.yaml`, creates `.agents/skills/.gitignore` and `.opencode/skills/.gitignore` (each containing `pnpm-*`), and installs the skill under `.agents/skills/pnpm-...` (gitignored). Without approval the CLI runs but the bundled skill is absent.
4. Verify with `pnpm exec react-tla find` and `pnpm exec react-tla explain useSyncExternalStore`, then `pnpm peers check` to report the TS warning.

## Pitfalls

- **A passing run proves only the exported invariants under the model's finite bounds.** State the bounds when reporting (values, array lengths, step depth); do not imply unbounded proof.
- **Never claim existing code is verified or buggy because a model passed/failed** — the model is a rewrite; duplicated logic drifts from the implementation. Note the drift risk.
- Check peer conflicts before adding react-tla to a repo: it wants an exact React 19.3.1 pin and TypeScript `^6.0.3`, which fights toolchains on TypeScript 7 (e.g. `tsrs`) or `^19.3.0` ranges. Prefer `npx`.
- tla-ts has no way to raise `number`/`string`/array bounds via flags: `number` only ranges `-3..3`, `string` only `"", "a", "b"`, arrays up to length 3. Express other values as literal unions.
- **Check the repo's pnpm supply-chain policy before adding these packages.** `tla` and `@0no-co/react-tla` ship versions weekly, so a repo with `minimumReleaseAge` (e.g. 10080 strict) blocks them with `ERR_PNPM_NO_MATURE_MATCHING_VERSION` (or "lockfile contains entries that the active policies reject"). Either wait for the packages to mature or add them to `minimumReleaseAgeExclude` — an explicit policy weakening, so confirm with the user first. When the user asks "when can this merge/install", the binding date is the latest `publish + 7 days` among every fresh package in the lockfile — read publish times with `npm view <pkg> time` and add 7 days; the newest one governs. pnpm 12 also asks to approve bundled agent skills: `pnpm approve <pkg>` writes `permissions: <pkg>: { skills: true }` to pnpm-workspace.yaml and creates `.agents/skills/.gitignore` + `.opencode/skills/.gitignore` containing `pnpm-*`.
- `tla` writes `Program_TTrace_<n>.tla` and `.bin` next to the model — add `Program_TTrace_*` to `.gitignore`, and remember `pnpm verify:tla` exits 12 whenever a model documents a known violation.
- **A co-located `.tla.ts` under `apps/`/`packages/` becomes part of the repo's normal checks** — if `lint`/`format`/`typecheck` target those dirs (oxlint/oxfmt/tsrs), the model must be lint-clean, formatted, and typecheck-clean or the pre-commit hook fails. Run `node_modules/.bin/oxfmt --write`, `oxlint`, and the typechecker directly on it before committing.
- **While waiting out `minimumReleaseAge`, `pnpm install`/`pnpm exec` fail on the pre-run dependency check (`verifyDepsBeforeRun`) even though node_modules already holds the packages.** `pnpm run <script>` still runs, and you can invoke `node_modules/.bin/<tool>` directly to bypass the check (for lint/format/typecheck during the wait).
- Async functions return a promise, so tla-ts classifies them as **checks, not actions** — do not try to model async I/O flows; model only the synchronous state machine underneath.
- For a standalone scratch dir with a default `package.json`, set `"type": "module"` or the CLI fails importing the `.ts` with `SyntaxError: Unexpected token 'export'`.
- When explaining TLA+/react-tla to this user (frontend engineer), strip raw TLA+ jargon (`owed`, `drain`, `stutter`, `publication`) into store/subscriber/re-render terms with one concrete metaphor. Present "what is proven" as a short plain-language list per invariant, and keep counterexamples concrete (which action sequence breaks which condition).
- When asked "is this code actually buggy?", answer in three buckets: normal use is fine / narrow timing window or bounded-state counterexample / transient and self-healing. Do not flatten these into a yes/no.
- Offer options as a plain-text numbered list in the reply body, not only through a clarify card — card-only choices can fail to display for the user.
- When the target repo lives on the user's machine, wait for / locate their working clone there (check remotes; stale local branches can lag `origin/main`), branch from `origin/main`, install and run the checks on that machine, commit locally, and ask before pushing or opening a PR.

## References

- `references/tla-ts-model-syntax.md` — model grammar, allowed types and their finite value sets, CLI flags/exit codes, worked examples.
- `templates/verify-tla.mjs` — discovery+runner: glob `*.tla.ts` under `apps/`/`packages/`, run `tla` on each, exit nonzero on any violation; copy into `script/` and wire as `verify:tla`.
