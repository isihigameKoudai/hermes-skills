# valibot `safeParse` vs neverthrow — which Result do I use?

Both give you a `Result`. Pick by what you need to *compose*.

## Prefer valibot `safeParse` (already in most repos) when…
- You are validating at a single boundary (API response, route param, parsed file).
- You only need "valid in / invalid out" and branch once on `.success`.
- You want zero new dependencies and consistency with existing valibot schemas.

```ts
import * as v from 'valibot';
const csvRowsSchema = v.pipe(v.array(v.array(v.string())), /* checks */);
const parseCsvRows = (csv: string) => v.safeParse(csvRowsSchema, csv2array(csv));
// -> { success: true; output: string[][]; issues: undefined }
//  | { success: false; output: unknown; issues: [...] }
if (!parsed.success) return log(parsed.issues);
use(parsed.output);
```

## Reach for neverthrow only when you need composition
1. **`.andThen()` / `.map()` / `.combine()`** — chaining multiple Result-returning
   functions into one pipeline (the DDD "check → read → decide → write" workflow).
   valibot has no composition; you'd hand-write the if/else chain.
2. **A custom error type `E`** — `Result<T, E>` carries a domain-specific failure union
   (`MISSING_UNIT_PRICE`, `ALREADY_RESOLVED`, …) in the signature so "what can fail" is
   documented by the type. `safeParse`'s failure is a fixed `InferIssue[]`.
3. **`ResultAsync`** — async work (DB, transactions) composed with the same `.andThen()`
   as sync code.

## Decision
A client-side store with no multi-step async workflow → valibot. An API/service layer with
`transactionRunner().andThen(load).andThen(decide).andThen(save)` and a custom error union
→ neverthrow. Don't add neverthrow for a single `safeParse`-able boundary.
