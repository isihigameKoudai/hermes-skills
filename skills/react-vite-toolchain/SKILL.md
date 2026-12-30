---
name: react-vite-toolchain
description: Use when enabling React Compiler or bumping Vite/React deps.
version: 1.0.0
author: Hermes Agent
license: MIT
metadata:
  hermes:
    tags: [react, vite, oxc, react-compiler, pnpm, dependencies]
    related_skills: [github]
---

# React / Vite toolchain: React Compiler & dependency upgrades

## When to Use

Enable/adopt the oxc (Rust) React Compiler in a Vite project, or bump
dependencies in a pnpm React monorepo with trust policies. Applies whenever
`compiler`, `oxc-transform-react`, or a peer-range / `minimumReleaseAge`
question comes up.

Adopting the oxc (Rust) React Compiler and safely bumping dependencies in a
pnpm Vite + React project. Procedure first; pitfalls attached to the step they
affect.

## Enable the oxc (Rust) React Compiler

Official path is the `@vitejs/plugin-react` `compiler` option — NOT a
community plugin.

1. devDependencies: `@vitejs/plugin-react` (>= 6.1) plus its optional peer
   `oxc-transform-react`.
2. `vite.config.ts`: `react({ compiler: true })`. Options ride the same key:
   `compiler: { compilationMode: 'infer' | 'annotation' | 'all', ... }`.
3. Verify it actually ran: `pnpm build`, then
   `grep -r "useMemoCache" dist/assets/*.js`. `useMemoCache` is React
   Compiler's memoization-cache hook — its presence in your OWN chunks proves
   the transform fired. A clean build with `compiler` enabled but no match means
   it silently did not run; re-check the wiring. (Small/empty component trees
   legitimately produce no matches — treat absence as ambiguous there.)

   ## Surface where the compiler bails out — oxlint, not eslint-plugin-react-hooks

   - **Do NOT recommend `react-compiler-healthcheck`.** It is unmaintained and slated
     for deletion (react/react #35772: "the only plan is to delete the code"), and
     1.0.0 has a critical bug where `isActionableDiagnostic` switches on removed
     `ErrorSeverity` members so every error is swallowed and it reports 100% on
     EVERY codebase (react/react #37138). It is also Babel-only, so it cannot judge
     the oxc/Rust compiler anyway. The oxlint `react/` rules (below) + DevTools
     `Memo ✨` badge are the correct replacement.

   The compiler SILENTLY skips any component/hook it cannot memoize (default
   `panicThreshold: 'none'`) — the build gives no feedback. To see WHERE it opted
   out, run the compiler validation-pass lint rules. oxlint implements them
   natively (v1.79+), so ESLint / `eslint-plugin-react-hooks` is NOT required.

   Rules (namespace `react/`): `immutability` (mutating props/state in render),
   `refs` (reading `ref.current` during render), `purity` (`Date.now()` /
   `Math.random()` in render), `static-components` (component defined inside a
   component), `incompatible-library`, `invariant`, plus the manual-memo
   validators `use-memo`, `void-use-memo`, `preserve-manual-memoization`.

   - They are ON by default (correctness category) the moment the `react` plugin
   is enabled, so `pnpm lint` already surfaces them. Listing them explicitly in
   `.oxlintrc.json` only documents intent / pins them against future default
   drift; set `error` to make a bailout actually gate lint-staged/CI. For
   experimental codebases (shaders, mediapipe, tensorflow) keep `warn` — the
   compiler will hit legitimate bailouts there.
   - Verify the rules actually fire before trusting a clean run: drop a
   deliberate `Math.random()`/`Date.now()` into a render body and expect
   `react(purity)`. Zero findings on the real tree is a valid result, not proof
   the rules are wired.
   - The authoritative "was it compiled" signal is React DevTools' `Memo ✨`
   badge (present = compiled). Lint detection is necessary, not sufficient.
   - `react/immutability` does NOT catch destructive ARRAY METHODS on props —
   `arr.sort()`, `arr.reverse()`, `arr.push()` mutate a prop reference in place
   and slip through ungrepped (only direct assignment mutation is caught).
   Enforce the dangerous class — `.sort()`/`.reverse()`, which RETURN the array
   and so *look* immutable — with dedicated rules: `unicorn/no-array-sort`
   (→ `toSorted()`) and `unicorn/no-array-reverse` (→ `toReversed()`), at
   `error`. They need `target: ESNext` (ES2023 methods) and flag the
   `[...arr].sort()` "safe" form too, so expect a handful of pre-existing hits
   to   fix on enable. `.push()`/`.pop()`/`.splice()` do not return the original
   array reference (length / element / removed-items), so they cannot be
   mistaken for a pure "copy and transform" — no rule exists for them and none
   is needed. The noisy fallback is
   `typescript/prefer-readonly-parameter-types` (forces `ReadonlyArray`; hundreds
   of violations on a real tree) — avoid unless the user opts into a gradual
   `warn` rollout. Do not propose hand-annotating props `Readonly`/`ReadonlyArray`
   as the fix — `readonly` is shallow (`Readonly<{ items: Item[] }>` still
   compiles `items.sort()`), and `@types/react` rejected `DeepReadonly` as too
   breaking; React enforces immutability via the compiler + these rules, not
   types. Expect these rules to surface REAL bugs in "pure" utils
   (`median(arr)` / `sortByKey(arr)` silently re-order the caller's array) —
   fixing them to `toSorted()` is a behavior change, so flag it explicitly.
   - Remaining Rules-of-React rules (all `react/` namespace, safe to set `error`
   when the tree is already clean): `hooks` (broader Rules of Hooks — distinct
   from `rules-of-hooks`), `set-state-in-render`, `set-state-in-effect`,
   `no-deriving-state-in-effects`, `rule-suppression` (validates `"use no memo"`
   opt-outs), plus optional `exhaustive-effect-dependencies`, `syntax`,
   `unsupported-syntax`.   To find which are clean before enabling, lint the tree
   with `--deny <rule>` for each and count violations. Discover the full rule
   inventory with `npx oxlint --rules` (add `--react-plugin` to list the `react`
   rules; the listing prints `react foo` with a space while the config key is
   `react/foo`).

## Adopt into an existing project (staged, low-risk)

The compiler SILENTLY bails out on anything it can't prove safe (default
`panicThreshold: 'none'`) — it will not crash the build, just skip memoizing the
violating components. So "enable last, after every rule passes" is unnecessarily
slow: the lint-first pass is for SIGNAL and bug-hunting, not safety. Recommended
sequence:

   1. Turn on the `react/` rules at `warn` (they are already ON by default in the
      correctness category once the `react` plugin loads; listing them documents
      intent). Verify they actually fire — drop a deliberate `Math.random()` /
      `Date.now()` into a render body and expect `react(purity)`, or a `.sort()`
      on a prop and expect `unicorn/no-array-sort`.
   2. Enable the compiler NOW (`react({ compiler: true })`) rather than last —
      violating components just bail out. Confirm it ran with
      `grep useMemoCache dist/assets/*.js` and, authoritatively, the DevTools
      `Memo ✨` badge.
   3. Fix violations gradually in editor/CI. Expect them to surface REAL latent
      bugs (destructive `.sort()` on a prop re-ordering the caller's array; a
      hidden hook behind a non-`use*` name), not merely "can't optimise" — treat
      each fix as a behaviour change and flag it.
   4. Promote the rules to `error` to gate lint-staged/CI.
   5. Resolve all, then confirm compiled coverage via the `Memo ✨` badge (lint
      is necessary, not sufficient).

## Library compatibility — mutable-object libraries do NOT "die"

    - The compiler only transforms YOUR source, never node_modules — library code
      runs as-is, so a library can't be "compiled to death".
    - A mutable/imperative library interacting badly has two modes, neither a
      crash: (a) the wrapping component BAILS OUT — safe, just unoptimised (the
      three.js / R3F, mediapipe, tensorflow class); or (b) the library's pattern
      looks pure to the compiler but isn't, so memoisation causes a subtle
      behaviour change (R3F uniforms copying; zustand `create()` hidden hook). (b)
      is the dangerous one to watch for.
    - Check React's official incompatible-library list, plus the
      `react/incompatible-library` lint rule (mechanically flags known-bad usage).
    - Prioritise auditing imperative/mutable API surfaces: three.js / R3F, D3 /
      GSAP / react-spring, mediapipe / tensorflow; and state libs whose returned
      hook must be named `use*` (zustand). Rule of thumb: an API that hands you an
      object to mutate will bail out — accept "not optimised there" instead of
      fighting it.

   ## Check peer ranges BEFORE pinning a peer/optional dep

`@vitejs/plugin-react` peer-depends on `oxc-transform-react` with a NARROW
minor range (e.g. 6.3.1 demands `>=0.152.0 <0.157.0`). Pinning the latest
`oxc-transform-react` against an older plugin fails.

- `npm view @vitejs/plugin-react peerDependencies` to read the accepted range,
  then pin `oxc-transform-react` INSIDE it — do not mirror its own latest tag.
- After every `pnpm install`, run `pnpm peers check`; it reports `unmet peer`
  with the exact wanted range. Track it down to zero.

## Respect the repo's pnpm trust policy

Read `pnpm-workspace.yaml` before bumping. This monorepo sets
`minimumReleaseAge` (minutes) + `minimumReleaseAgeStrict: true` + `trustPolicy`,
so a package published within the cutoff is REFUSED at install (respecting
`minimumReleaseAgeExclude`). Symptom: `npm view <pkg> version` shows something
newer than what `pnpm outdated` lists as "latest" — that gap is the cutoff
filtering fresh releases.

- Pin to the newest version that is >= the age cutoff:
  `npm view <pkg> time --json` lists publish dates.
- The cutoff applies to TRANSITIVE platform bindings too (`@tsrs/darwin-arm64`,
  `@oxc-transform-react/binding-*`, …). Excluding only the top package
  (`tsrs@7.1.0`) still fails until every `@tsrs/*@7.1.0` shard is excluded —
  the install error lists all of them. Prefer the newest version that is
  already >= the cutoff over wiring a glob of excludes.
- `trustPolicy: no-downgrade` flags the OLD lockfile entry when its
  `minimumReleaseAgeExclude` line is removed: `ERR_PNPM_TRUST_DOWNGRADE`
  "possible package takeover". Keep the exclude, or run `pnpm clean --lockfile`
  to drop the stale trusted entry before reinstall.
- Do NOT add a package to `minimumReleaseAgeExclude` just to pull a fresh
  release in without asking the user — that is a deliberate security stance.

## Order & gates

1. Read `package.json` (root + each workspace) and `vite.config.*` first.
2. Apply config + version edits.
3. `pnpm install` — watch for trust-policy refusals (it prints publish date +
   cutoff).
4. `pnpm peers check` — fix any unmet peer.
5. `pnpm build` (this repo's build = `tsc && vite build`) — must pass.
6. `pnpm typecheck` (tsrs) + `pnpm lint` + `pnpm test` — the FULL gate. A major
   bump almost always passes `build` but fails `typecheck` (type shape changed)
   or `test` (hand-rolled mocks); do not stop at build.
7. Grep `dist/` for `useMemoCache` to confirm the compiler transformed.

## Major version upgrades

A major bump rarely fails `build` — it fails `typecheck` (types added/removed)
and `test` (hand-rolled mocks reimplement the old shape). Run the full gate and
fix the breakage rather than reverting the major, unless the user decides
otherwise.

- **A type gaining a required member breaks every hand-rolled mock of it.** The
  fix is to add the missing member to each mock object literal, not to loosen
  the type. Grep the test tree for the SYMBOL before widening any signature —
  the compiler error points at the mock literal, and there is usually one per
  `*.test.ts` that constructs it.
- **vitest 5: `new` on a `vi.fn()` whose implementation is an arrow function
  throws `is not a constructor`** — the constructor call applies `new` to the
  implementation itself. Make constructor mocks constructible:
  `vi.fn().mockImplementation(function () { return instance; })`, never
  `() => instance`.
- **vitest 5 / Vite 8 warn on `__dirname` in config** (native config loader is
  coming). Replace with `import.meta.dirname` or
  `path.dirname(fileURLToPath(import.meta.url))` in `vitest.config.ts`.

## Pitfalls

- **Community `oxc-plugin-react-compiler` / `vite-plugin-oxc` double-import
  React** → `Invalid hook call` at runtime. Use only the official
  `@vitejs/plugin-react` `compiler` option.
- **React Compiler must see JSX before any other transform.** The emotion
  `css`-prop/pragma and constant/inline-element plugins rewrite JSX first and
  break it. oxc runs the compiler before its own JSX transform, so don't add a
  pre-JSX rewrite plugin on top.
- **`react({ compiler: true })` defaults to `infer` mode.** If output looks flaky, drop to `annotation` before assuming the compiler is broken.
- **`@react-three/fiber` ≥9.6 copies `<shaderMaterial uniforms>` into the material's own stable object.** Mutating the page-side `uniforms` object (or a `useMemo`'d `new ShaderMaterial`) no longer reaches the rendered shader — `u_time` stays 0 and time/animation freezes (surfaces after bumping `three`/`@react-three/fiber`). Fix: put a `ref` on `<shaderMaterial>` and mutate `ref.current.uniforms.time.value = elapsed` inside `useFrame`; for uniforms driven outside React (audio/mouse via `setInterval`/rAF), share the material's `uniforms` back to the parent through a `uniformsRef` prop instead of mutating the page-side object. Also: mutating a uniform via `ref.current.uniforms.x.value = …` does NOT trip `react/immutability` (refs are the sanctioned mutable escape hatch), whereas mutating a `useMemo`'d object does.
- **`server.proxy` in `vite.config.ts` only exists under `vite dev`** — in
  production it is silently ignored, so a relative API path (`/binance`,
  `/gmo` proxied to an external origin in dev) hits the host's SPA fallback
  rewrite and returns `index.html`. `response.json()` then throws
  `Unexpected token '<', "<!DOCTYPE"... is not valid JSON` — the HTML is the
  app's own shell, NOT a CORS block (CORS would read 'blocked by CORS
  policy'). Mirror the dev proxy in the host's reverse-proxy config. Vercel:
  add `{ "source": "/api/:path*", "destination":
  "https://api.example.com/:path*" }` BEFORE the `/(.*)` → `/` catch-all
  (first-match wins). Caveat: the host's cloud IPs can be geo-blocked by the
  target API (Binance returns 451 from some regions) — verify on the deployed
  preview; if blocked, fall back to an explicit serverless-function proxy.
- **A library factory that returns a hook-like function (e.g. zustand
  `create()`) must be named `use*`.** The compiler treats a non-`use*` call as a
  plain function and memoizes it behind `react.memo_cache_sentinel`, so the
  hidden hook is skipped on later renders → Hooks-order mismatch and a
  commit-phase crash (`undefined.destroy`). This is NOT lintable —
  `rules-of-hooks` and `react/hooks` both miss it because the hook call lives
  inside the library — so it is a naming convention, not something a rule can
  flag. Any function that is, or wraps, a hook must start with `use`.
- **Three.js uniform animation: mutate `.value` in place, AND via the material
  ref — not the object you passed in.** Two traps compound when a shader that
  should animate over time instead renders frozen. (1) Never REASSIGN the
  uniform: `uniforms.time = { value: elapsed }` swaps in a new object every
  frame, but `WebGLUniforms` caches the uniform object reference at first
  render, so `u_time` stays 0 forever. (2) react-three-fiber v9.8+ COPIES the
  `<shaderMaterial uniforms={obj}>` prop into the material's own stable object
  (for React Compiler compatibility) — so mutating the object you passed in,
  or a `useMemo(() => new ShaderMaterial({ uniforms }))` holding a copy, does
  NOT reach the rendered shader. Hold a `ref` on `<shaderMaterial>` and mutate
  `materialRef.current.uniforms.time.value = elapsed` inside `useFrame` (guard
  `if (!materialRef.current) return`). The ref form also avoids the
  `react/immutability` false positive: mutating `ref.current` is the sanctioned
  escape hatch and is NOT flagged, whereas mutating the page-side `uniforms`
  object (a value passed to a hook) IS flagged (`Modifying a value previously
  passed as an argument to a hook`) — that flag points at the wrong approach,
  so fix it with the ref rather than suppressing it.
