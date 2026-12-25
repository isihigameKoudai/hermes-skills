---
name: dependency-governance
description: Use when adding dependency-cruiser/knip to a JS/TS monorepo.
version: 1.0.0
author: Hermes Agent
license: MIT
metadata:
  hermes:
    tags: [dependency-cruiser, knip, monorepo, typescript, import-boundaries, dead-code]
    related_skills: []
---

# Dependency governance (dependency-cruiser + knip)

## When to Use

- Introducing or configuring `dependency-cruiser` (import direction/boundary, cycles, orphans, unresolvable imports) in a JS/TS repo.
- Introducing or configuring `knip` (unused files/exports/types/dependencies) in a monorepo.
- Distinguishing which of the two tools to use for a dependency- or dead-code question.

Two complementary tools — do NOT treat them as interchangeable:

- **dependency-cruiser** — sees file-level dependency EDGES. Enforces import direction/boundaries, cycles, orphans, unresolvable imports. Cannot tell you which *exports* are used.
- **knip** — symbol-level, whole-program from entry points. Finds unused files, unused exports/types, unused dependencies.

Decide up front: direction/boundary → cruiser; dead code / unused deps → knip. They overlap only on "completely orphaned file".

## dependency-cruiser + TypeScript — the silent-zero trap

- `tsc` parser supports `>=2.0.0 <7.0.0 || >=7.1.0 <8.0.0`. On TypeScript 7.0.x it silently cruises **0 modules** — a run that prints "0 modules, 0 dependencies" is a missing-parser FAILURE, not a clean bill of health. Fix: set `parser: 'swc'` and install `@swc/core`.
- `@swc/core` is a native binary: add it to pnpm `allowBuilds` (or `pnpm approve-builds`), else its postinstall is skipped and the binding fails to load.
- After any TS/parser change, confirm the run reports a nonzero module count.

## Config for a pnpm monorepo

- Do NOT `extends: 'dependency-cruiser/configs/recommended'` on pnpm — its `no-non-package-json` false-positives on deep `.pnpm/...` vitest paths. Write a small explicit `forbidden` set instead (layering + no-circular + no-orphans + not-to-unresolvable).
- `options.externalModuleResolutionStrategy: 'node_modules'` makes `@scope/*` workspace imports resolve to `packages/*` realpaths — the layering `to.path` regexes depend on this.
- `options.enhancedResolveOptions.conditionNames: ['import','require','node','default']` — without it, ESM-only deps (vite, etc.) false-positive on `not-to-unresolvable`.
- `options.tsConfig.fileName` points at the root tsconfig that carries the `@/*` alias.
- Optional license gate: `to.license` / `to.licenseNot` (regex) match the dependency's SPDX license — `{ to: { license: 'GPL' } }` substring-matches GPL/LGPL/AGPL. Not enabled by any default config; add explicitly. Detection reads only a STRING `license` field from the dep's package.json — object-form `{ "type": "MIT" }` is silently missed. Prove the matcher fires by pointing a throwaway `--config` at `'MIT'` and confirming many hits (`pnpm exec depcruise`, not the bare bin — `.bin` is not on PATH).
- See `templates/dependency-cruiser.cjs` for a known-good layered-monorepo config.

## Verify a boundary rule actually fires

Inject a temporary file with a violating import (a RELATIVE cross-package path like `import x from '../domains/...'`), run, confirm the rule errors, delete the file. Relative crossings are the case a layering rule must catch. Nuance: an *undeclared* bare `@scope/*` import from another package fails as `couldNotResolve` under pnpm's strict workspace isolation — a different (also useful) signal, not a layering hit.

## knip

- knip auto-detects entry points from package.json `main`/`exports`/`types` + auto-applied plugins (vite, vitest, tanstack-router, …). Do NOT set `entry`/`project` at the ROOT of the knip config — they are scoped to the root workspace and report "no matches". Rely on auto-detect, or use the `workspaces` key for per-package overrides.
- Library semantics: a package whose `main` points at an `index.ts` barrel is treated as a library — symbols re-exported from the barrel are public API and are NOT flagged (leave `includeEntryExports` unset/false). Truly dead code (exported deep in a file but never re-exported through the barrel, or never imported) IS flagged.
- Add any tool-parser-only dependency (e.g. `@swc/core`, used only as dependency-cruiser's `parser`) to `ignoreDependencies` — knip cannot see the parser option.
- Under pnpm `minimumReleaseAgeStrict`, `pnpm add knip` resolves to the newest version older than 7 days, not `latest`. Expected — not a bug, not auto-upgraded.
- See `templates/knip.json`.

## Pitfall: orphan ≠ dead code under a build alias

`no-orphans` flags files reachable ONLY through a Vite/tsconfig alias (e.g. a stub aliased to satisfy a dependency's internal `import("@scope/pkg")`). That is the tool correctly saying "reachable only via build alias", not dead code — grep the aliased dependency's own source for the dynamic import before deleting the stub.
