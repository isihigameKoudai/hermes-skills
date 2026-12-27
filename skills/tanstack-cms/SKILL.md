---
name: tanstack-cms
description: Use when deploying or designing with TanStack CMS.
version: 1.0.0
author: Hermes Agent
license: MIT
metadata:
  hermes:
    tags: [cms, tanstack, headless-cms, postgres, cloudflare]
    related_skills: [system-design]
---

# TanStack CMS

An agent-native, schema-as-code CMS running **inside a TanStack Start app**, with TanStack DB as the data layer for your own components. Reference for evaluating, deploying, or designing a system on it (e.g. a microCMS replacement).

## When to Use

Evaluating TanStack CMS for adoption, deploying it to production (Neon/R2/Cloudflare), or designing a content system on it. Read the mental model and deployment facts before making feasibility claims.

## Mental model (what is Start-locked vs headless)

- **`@tanstack/cms-core`** — framework-agnostic engine ("No React"): validation, roles, review queue, revisions, workflow, SEO, webhooks, via a pluggable `StorageAdapter`/`MediaAdapter`.
- **`@tanstack/cms-api`** — operations registry + HTTP handler + MCP server. The HTTP API mounts as Start routes via `createRoutes(definition)`.
- **`@tanstack/cms-ui-react`** — the React admin UI, mounted as a package route tree with `createRoutes(definition)`.
- **`@tanstack/cms-client`** — typed fetch client (`createCmsClient({ baseUrl })`), framework-agnostic (only needs `fetch`); works in browsers, other frameworks, edge, scripts. Cross-origin by design.
- **`@tanstack/cms-store-postgres`** / **`@tanstack/cms-media-s3`** — storage (Postgres; PGlite for dev) and media (S3/R2/MinIO/B2).
- **`@tanstack/cms-ui-dom`** — experimental (0.x), framework-agnostic renderers; ignore for 1.0 decisions.

The admin UI (and its "schema → auto-generated UI" win) is Start+React-locked. The **delivery API is headless**: `/api/cms/v1` (versioned, OpenAPI) served by the typed client, anonymous read returns published-only.

## Deployment facts

- **Node 22.13+.** `vite build` → `.output/`, run `node .output/server/index.mjs`. Docker is the reference runtime (`node:22-slim`). Production with **no `auth` config disables all admin/write access** — auth is mandatory. `auth.getUser({ request })` returns `{ id, name, role } | null` (roles `viewer`/`author`/`editor`/`admin` + custom); `null` = unauthenticated. API-key requests resolve their own role (getUser returns `null` for them).
- **Storage**: dev default is embedded **PGlite** (in-process, no server). Production uses `createPostgresStorage()` — **self-hosted Postgres or Neon**. Cloudflare D1 is SQLite and **does NOT work** (store is Postgres-only).
- **Migrations need a direct (or session-pooling) connection** — the `pg_trgm`/advisory-lock migration step can't run on a transaction-pooled connection. Pass `migrationConnectionString` → `DIRECT_DATABASE_URL`; app traffic may use pooling PgBouncer.
- **Media**: `createS3Media({ bucket, endpoint, publicUrl })`; R2 endpoint is `https://<account-id>.r2.cloudflarestorage.com`, region `auto`. `publicUrl` makes `/api/media/<id>` redirect to a CDN.
- **Image transforms need `sharp`** (optional peer dep): `?w=&format=auto` → WebP/AVIF. Without sharp the original bytes are served. sharp is a native module — pin it inside the Docker image.
- **Live events (`/api/cms/v1/events`) are in-process SSE.** On multi-instance/serverless, a client only sees writes from its own instance — use webhooks for cross-instance fan-out.
- **Serverless/scale-out needs a shared `security.rateLimitStore`** (e.g. Redis), otherwise in-memory limits are per-process and near-noop.
- **Cross-origin cookie auth** requires the caller's origin in `security.allowedOrigins`.
- **Secrets must be read lazily** (inside a function), never at module scope, because `cms.config.ts` is bundled for both client and server.

## Decoupling for a separate public site

- Mount only what you need: `createRoutes(definition, { public: false })` = admin + API, no public pages; `{ admin: false }` = edit from elsewhere; or mount API alone via `createCmsApiHandler()` from `@tanstack/cms-api/http` in a non-Start server.
- Public site consumes `/api/cms/v1` through the typed client (`mode: 'live'` → published-only), or TanStack DB collections (`createCmsCollectionOptions`) if the consumer also uses TanStack DB.
- For a **static-first** public site, Astro 7 + Cloudflare Workers is the lean default (Astro's Cloudflare adapter dropped Pages → deploy to Workers/Static Assets). "Regenerate only what changed" is Astro route caching + cache-tag invalidation driven by a CMS webhook, not a rebuild or a config toggle. See `references/cloudflare-delivery.md` for the pattern and free-tier thresholds.

## Cloudflare feasibility (summary)

Workers is an official TanStack **Start** target, but the **CMS's reference deployment is Node**. All-Cloudflare is possible with caveats: Postgres must be **Neon (via Hyperdrive)** since there's no CF-native Postgres; **R2** for media (egress-free); **sharp won't run in Workers** (skip it or use Cloudflare Images); SSE and rate-limits degrade on serverless. Safest is Node server + Neon + R2/CDN. Cloudflare free-tier thresholds (when $0 ends) are in `references/cloudflare-delivery.md`.

## Adoption cautions

- New/pre-`1.0`-feel API: `CmsRouteKey` etc. are public and can break. Pin versions; wrap through a thin shared schema layer to localize churn.
- Migration skills ship for Payload / WordPress / Astro Starlight / EmDash — **no microCMS migration skill**; you write the content-mapping yourself.

## Verified schema & auth API

Concrete `defineCollection`/`defineBlock`/`auth.getUser` shapes and the Cloudflare Access wiring pattern are in `references/schema-auth-api.md`. Scaffold from upstream `starters/` (headless-api) or `examples/blog`, not from zero.
