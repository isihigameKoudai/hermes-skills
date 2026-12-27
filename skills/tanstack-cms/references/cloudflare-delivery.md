# Cloudflare delivery & free-tier economics (decoupled public site)

Depth for the static-first public-site pattern and when Cloudflare billing actually starts. Numbers are 2025–2026 era — re-verify against the current pricing pages before quoting in a fresh decision.

## Static-first public site (decoupled)

- CMS mounts **admin + API only** (`createRoutes(definition, { public: false })`); the public site is a separate origin that reads the typed client with `mode:'live'` (published-only).
- **Astro 7 + Cloudflare Workers** is the lean static-first choice. Astro's `@astrojs/cloudflare` adapter **dropped Cloudflare Pages support** — deploy to Workers with Static Assets, not Pages.
- Default `output` is fully static (SSG); JS ships only where an island is used. If no adapter is needed for pure SSG, you can skip it entirely.
- "Regenerate only what changed" is **not a build step** — it's **Astro 7 route caching + cache-tag invalidation**: a CMS webhook calls `/api/revalidate` → `cache.invalidate({ tags: ['post:slug'] })` → only tagged responses purge, next request re-renders. Give aggregate/listing pages a shared tag (e.g. `post-index`) so they invalidate together with their items.
- Revalidation is **not a config toggle**: enabling it means `output:'server'` + the adapter + a cache provider + a `/api/revalidate` endpoint that calls `invalidate()`. Keep route-caching snippets as *commented* extension points, never present them as "just uncomment to enable".
- Start pure SSG (CMS webhook → `wrangler deploy` rebuild) until scale forces route caching.

## Cloudflare free-tier thresholds (when billing starts)

| Service | Free tier | Billing starts at |
|---|---|---|
| Workers Static Assets | free & unlimited (storage free) | effectively none (within 20,000 assets / 25 MiB per file) |
| Workers requests (SSR/on-demand) | 100,000/day, 10 ms CPU/invocation | beyond → Workers Paid $5/mo (10M req incl.) |
| R2 storage | 10 GB-month | > 10 GB → ~$0.0185/GB-month |
| R2 operations | Class A 1M / Class B 10M per month | beyond → ~$4.50/M (A), ~$0.36/M (B) |
| R2 egress | free (unlimited) | none |
| Cloudflare Access (SSO) | 50 users | beyond |

- A pure-SSG public site is **free & unlimited** — static-asset requests are never billed against the Worker request quota.
- The real billing trigger is enabling on-demand SSR/route caching: then every request invokes the Worker and counts toward 100k/day. Route caching saves CPU, **not** request billing (cache hits bill the same as a re-render).
- R2 media > 10 GB is usually the first real bill for image-heavy sites.
- Workers Logs/Observability became metered (late 2026) with a shared ingestion/storage allowance.
- Outside Cloudflare, Fly.io (CMS app) and Neon (DB) bill first in practice — factor those into any "free" estimate.