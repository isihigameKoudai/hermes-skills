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
- `options.exclude: { path: '^(.../dist|coverage)/' }` — exclude build output and generated dirs from the cruise. Cruising a top-level dir (`depcruise packages apps`) picks up `apps/web/dist/` after a `build` and explodes with hundreds of false positives (circular imports INSIDE minified chunks). Add it up front, before the first real run, not after you see the noise.
- Optional license gate: `to.license` / `to.licenseNot` (regex) match the dependency's SPDX license — `{ to: { license: 'GPL' } }` substring-matches GPL/LGPL/AGPL. Not enabled by any default config; add explicitly. Detection reads only a STRING `license` field from the dep's package.json — object-form `{ "type": "MIT" }` is silently missed. Prove the matcher fires by pointing a throwaway `--config` at `'MIT'` and confirming many hits (`pnpm exec depcruise`, not the bare bin — `.bin` is not on PATH).
- See `templates/dependency-cruiser.cjs` for a known-good layered-monorepo config.

## Verify a boundary rule actually fires

Inject a temporary file with a violating import (a RELATIVE cross-package path like `import x from '../domains/...'`), run, confirm the rule errors, delete the file. Relative crossings are the case a layering rule must catch. Nuance: an *undeclared* bare `@scope/*` import from another package fails as `couldNotResolve` under pnpm's strict workspace isolation — a different (also useful) signal, not a layering hit.

## Boundary rules: peer-folder isolation (`$1` group matching)

Forbid cross-imports between sibling folders while still allowing within-folder imports (e.g. a `features/*` must NOT import another `features/*`): capture a path segment in `from.path`, then forbid it in `to.pathNot` via a backreference.

```js
{
  name: 'no-inter-feature-imports',
  from: { path: '^apps/web/src/features/([^/]+)/' },
  to: { path: '^apps/web/src/features/([^/]+)/', pathNot: '^apps/web/src/features/$1/' },
},
```

- `$1`…`$N` reference the capture groups of `from.path` (`$0` = the whole match); a `([^/]+)` in `to.path` is a bare matcher, not referenced.
- Rules match RESOLVED paths, so `@/features/X` aliases and relative `../features/X` are caught by the same `to.path` regex.
- When a newly-added boundary rule flags EXISTING violations, fix them by relocating the re-used code to a neutral home and repointing the importers — never carve per-import exceptions (they defeat the boundary). Neutral homes by kind: `shared/ui/` for reusable UI (use `ui`, NOT `components` — this user dislikes the `components` dir name everywhere, including feature-internal `features/*/components/` folders, which get renamed to `ui/` too), `shared/layouts/` for app-shell layout/navigation (root layout, header, menu, wired via the router `__root`), `@utils/*` for library code. A component used by only ONE feature belongs under that feature's dir instead.

## Vertical layering within a folder (LAYER_LEVELS generator)

When each `features/*` (and `shared/`) carries an ordered set of sub-dirs with a "lower may not import higher" rule, express the order as ONE array and generate the forbidden rules — hardcoding every upward edge is verbose and drifts out of sync. Same array = same level (those may import each other).

```js
const LAYER_LEVELS = [
  ['constants'],          // bottom
  ['api', 'modules'],     // siblings — may cross-import
  ['ui'],
  ['layouts'],
  ['pages'],              // top
];
function buildLayerRules(scopeLabel, fromPath, toRef) {
  const rules = [];
  for (let i = 0; i < LAYER_LEVELS.length - 1; i++) {
    rules.push({
      name: `no-upward-import-${scopeLabel}-${LAYER_LEVELS[i].join('-')}`,
      severity: 'error',
      from: { path: `${fromPath}(?:${LAYER_LEVELS[i].join('|')})/` },
      to: { path: `${toRef}(?:${LAYER_LEVELS.slice(i + 1).flat().join('|')})/` },
    });
  }
  return rules;
}
```

- Use a NON-capturing `(?:…)` for the layer group so the scope capture stays `$1`.
- Call once per scope and spread into `forbidden`: features uses `fromPath '^…/features/([^/]+)/'` + `toRef '^…/features/$1/'` (keeps the rule within one feature), shared uses `'^…/shared/'` for both. The `$1` keeps layer rules intra-scope and non-overlapping with the peer-folder rule.
- "Higher imports everything below, reverse forbidden" falls out automatically — each rule blocks one layer from reaching any layer ABOVE it.
- User's DI convention: a provider `service` layer must not reach up into the store it serves (`service → store` forbidden even though store sits below it), but TYPE-ONLY `import type` (e.g. in `type.ts`) is exempt — only runtime imports count. A type-only `import type { X }` edge carries `dependencyTypes: ['local','import','type-only']` (confirm with a `-T json` dump) — exclude it so the rule fires on runtime edges only: `to: { path: '…/stores/', dependencyTypesNot: ['type-only','type-import','pre-compilation-only'] }`.
- Before mass-fixing a burst of `no-upward-import-*` hits, suspicion falls FIRST on the order, not the code: dump the real edges (`-T json`) and check actual direction. A module that imports both `stores` and `services` sits ABOVE them — so React `hooks/` pulling from `../stores` and `../services` means an order of `hooks < stores < services` is the bug, not the hooks; moving that one layer clears every violation with zero code change. Confirm a corrected order with the user rather than mass-rewriting the violating files.

## knip

- knip auto-detects entry points from package.json `main`/`exports`/`types` + auto-applied plugins (vite, vitest, tanstack-router, …). Do NOT set `entry`/`project` at the ROOT of the knip config — they are scoped to the root workspace and report "no matches". Rely on auto-detect, or use the `workspaces` key for per-package overrides.
- Library semantics: a package whose `main` points at an `index.ts` barrel is treated as a library — symbols re-exported from the barrel are public API and are NOT flagged (leave `includeEntryExports` unset/false). Truly dead code (exported deep in a file but never re-exported through the barrel, or never imported) IS flagged.
- Add any tool-parser-only dependency (e.g. `@swc/core`, used only as dependency-cruiser's `parser`) to `ignoreDependencies` — knip cannot see the parser option.
- Under pnpm `minimumReleaseAgeStrict`, `pnpm add knip` resolves to the newest version older than 7 days, not `latest`. Expected — not a bug, not auto-upgraded.
- See `templates/knip.json`.

## Pitfall: orphan ≠ dead code under a build alias

`no-orphans` flags files reachable ONLY through a Vite/tsconfig alias (e.g. a stub aliased to satisfy a dependency's internal `import("@scope/pkg")`). That is the tool correctly saying "reachable only via build alias", not dead code — grep the aliased dependency's own source for the dynamic import before deleting the stub.

`no-orphans` also flags anything referenced by a TOOL/script rather than by an import — TLA model files (`*.tla.ts`, reached only by the `verify:tla` discovery script), generator inputs, codemod fixtures — as well as those alias-only stubs. These are intentional, not dead. Keep `no-orphans`'s `pathNot` in sync with whatever `knip.json` already `ignore`s (add `*.tla.ts`, draft fixtures, stubs to BOTH), or the two tools disagree: knip stays quiet while `depcruise` emits an orphan warning per file that fails a `lint:deps` CI step.

## Pitfall: knip "unused export" ≠ dead code (barrel over-exposure)

A barrel re-export that nothing imports does NOT mean the underlying module is dead — it may be reached transitively. Example: `fluids/index.ts` re-exports the whole Navier-Stokes simulation, but consumers only `import { WebGL }`, and `WebGL.ts` internally reaches `Output → Simulation → Advection…`. The fix is to trim the barrel to its actually-consumed exports (`WebGL`/`Mouse`), not delete the simulation. Before deleting any "unused export/type", grep the module's own files for internal imports — an `export` used only in-file is fixed by dropping the `export` keyword, not deleting the symbol. A duplicated generated file (e.g. a stale `routeTree.gen.ts` sitting next to the active `generated/routeTree.gen.ts`) is an old generation — diff its route list against the active target and confirm zero references before deleting.

## Vertical layering + feature isolation rules

- "feature X can't import a different feature, but can import its own" = dependency-cruiser **group matching**: capture the folder in `from.path: '^…/features/([^/]+)/'`, then reference it in `to` as `$1` (`to.path: '^…/features/$1/…'`, or `to.pathNot` to exclude it). `$1` is always the FROM capture group.
- Generate the vertical order from one array (`LAYER_LEVELS`) instead of hand-writing N² rules: for each layer emit "this layer must not import any higher layer". A grouping folder that holds two sub-layers (e.g. `domains/{constants,models}`) is two entries: `domains/constants`, `domains/models` (the `/` in the layer name is literal). Verify against the real code — the ordering must match actual import direction (e.g. hooks import stores+services, so hooks sits ABOVE both).
- "A must not import B at runtime, but `import type` is fine" → `to.dependencyTypesNot: ['type-only','type-import','pre-compilation-only']`. Confirm the classification first with `-T json`: type-only edges report `dependencyTypes: ["local","import","type-only"]`.
- `options.exclude: { path: '^(dist|coverage)/' }` — otherwise a `pnpm build` leaves `dist/` under a cruised dir and floods the run with false positives on minified chunks.
