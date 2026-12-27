# Schema, block & auth API (verified against upstream examples)

Concrete API shapes so schema/auth authoring doesn't require re-reading the repo. Verified against `examples/blog` and `docs/deployment/production.md`.

## auth.getUser (mandatory)

- Returns `{ id: string, name: string, role: Role } | null`, where Role ∈ `viewer`/`author`/`editor`/`admin` (+custom). Return `null` = unauthenticated.
- Production must wire it to your IdP; `createMockAuth()` (from `@tanstack/cms-ui-react`) is the dev-only role switcher.
- API-key requests (`Bearer tscms_…`) resolve their own role internally — `getUser` returns `null` for them.

### Cloudflare Access wiring

Access injects a JWT into the `cf-access-jwt-assertion` header on every SSO-authenticated request. Verify with `jose`, then map email→role:

```ts
import * as jose from 'jose'
const TEAM = process.env.CF_ACCESS_TEAM!            // example.cloudflareaccess.com
const AUD  = process.env.CF_ACCESS_AUD!             // must match the Access app AUD
const ROLE_MAP = { '[REDACTED_EMAIL]': 'admin', '[REDACTED_EMAIL]': 'author' }

export async function getUser({ request }: { request: Request }) {
  const t = request.headers.get('cf-access-jwt-assertion')
  if (!t) return null
  try {
    const { payload } = await jose.jwtVerify(
      t, jose.createRemoteJWKSet(new URL(`https://${TEAM}/cdn-cgi/access/certs`)),
      { audience: AUD, issuer: `https://${TEAM}` })
    const email = Array.isArray(payload.email) ? payload.email[0] : String(payload.email ?? '')
    const role = ROLE_MAP[email] ?? 'author'          // unknown → lowest role
    return { id: email, name: email, role }
  } catch { return null }
}
```

`aud`/`iss`/`exp` mismatch fails verification — that rejection (not app logic) is what keeps `/admin` off the public surface when Access is the front door.

## Schema API

- `defineCollection({ name, label, titleField, imageField, summaryField, bylineField, bodyField, dateField, schemaType, path, publicPrefix, admin.columns, fields })`.
- `defineCmsDefinition({ collections })` from `@tanstack/cms-core/definition`. Helpers: `seoField()` (adds title/description/OG), `redirectsCollection()` (301 on slug change).
- Field types observed in the wild: `text`, `textarea`, `markdown`, `image`, `boolean`, `select({options})`, `multiselect({options})`, `date`, `slug({from, nested})`, `relation({collection, many})`, `blocks`, `json` (plus `richtext`/`group`/`array` named in docs).
- Field options: `required`, `unique`, `index`, `description`, `access: { read/write: [roles] }`.

## Block API

- `defineBlock({ type, label, fields })` from `@tanstack/cms-core`. Blocks live in `blockTypes`, passed to `defineCms`.
- A `blocks` field stores an array discriminated by `_type`: `{ _type: '<block.type>', ...fields }`.
- Public rendering = `defineRenderers` maps block type → component; the blog example renders custom blocks itself.

## defineCms config

```ts
defineCms(definition, {
  storage: createPgliteStorage,          // dev (factory ref, @tanstack/cms-store-postgres/pglite)
  blockTypes, ai, seed,
  i18n: { locales: [{ code: 'ja', label: '日本語' }] },
  publishing: livePublishing(),          // @tanstack/cms-core
  auth: { getUser },
})
// prod storage: createPostgresStorage({ connectionString, migrationConnectionString })
```

## Scaffold starting points

- upstream `starters/` (e.g. `starters/headless-api`) — copy, don't bootstrap from zero.
- `examples/blog` — full admin + blocks + SEO + AI reference impl.
