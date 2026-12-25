/** @type {import('dependency-cruiser').IConfiguration} */
// Known-good config for a layered pnpm monorepo (packages/ + apps/web features/shared).
// Adapt the path prefixes and LAYER_LEVELS to your actual layout before using.

// ── Vertical layering within features/* and shared/ (bottom → top). ──
// Lower layer must not import a higher layer; same array = same level (may cross-import).
const LAYER_LEVELS = [
  ['domains/constants'], // constants (bottom)
  ['domains/models'], // domain models
  ['api', 'modules'], // data access / logic (siblings)
  ['stores'], // state
  ['services'], // DI services
  ['hooks'], // React hooks (coordinate stores + services → sits ABOVE them)
  ['ui'], // UI components
  ['layouts'], // layouts
  ['pages'], // pages (top)
];

// Generate one "lower layer → higher layer forbidden" rule per upward edge.
function buildLayerRules(scopeLabel, fromPath, toRef) {
  const rules = [];
  for (let i = 0; i < LAYER_LEVELS.length - 1; i++) {
    const from = LAYER_LEVELS[i];
    const to = LAYER_LEVELS.slice(i + 1).flat();
    rules.push({
      name: `no-upward-import-${scopeLabel}-${from.join('-')}`,
      comment: `${scopeLabel}: ${from.join('/')} must not import higher layer [${to.join('/')}]`,
      severity: 'error',
      from: { path: `${fromPath}(?:${from.join('|')})/` },
      to: { path: `${toRef}(?:${to.join('|')})/` },
    });
  }
  return rules;
}

// $1 references the from-path capture group → keeps each rule within one feature.
const featureLayerRules = buildLayerRules(
  'feature',
  '^apps/web/src/features/([^/]+)/',
  '^apps/web/src/features/$1/',
);
const sharedLayerRules = buildLayerRules(
  'shared',
  '^apps/web/src/shared/',
  '^apps/web/src/shared/',
);

module.exports = {
  forbidden: [
    // ── package layering: apps/web -> packages/{domains -> modules -> core} ──
    {
      name: 'layer-core-is-leaf',
      severity: 'error',
      from: { path: '^packages/core' },
      to: { path: '^(packages/(modules|domains)|apps/web)' },
    },
    {
      name: 'layer-modules-below-domains',
      severity: 'error',
      from: { path: '^packages/modules' },
      to: { path: '^(packages/domains|apps/web)' },
    },
    {
      name: 'layer-domains-below-web',
      severity: 'error',
      from: { path: '^packages/domains' },
      to: { path: '^apps/web' },
    },
    // ── apps/web boundaries ──
    {
      name: 'no-inter-feature-imports',
      severity: 'error',
      from: { path: '^apps/web/src/features/([^/]+)/' },
      to: { path: '^apps/web/src/features/([^/]+)/', pathNot: '^apps/web/src/features/$1/' },
    },
    {
      name: 'shared-not-to-features',
      severity: 'error',
      from: { path: '^apps/web/src/shared/' },
      to: { path: '^apps/web/src/features/' },
    },
    // ── vertical layering (generated) ──
    ...featureLayerRules,
    ...sharedLayerRules,
    // ── DI: services must not import stores at RUNTIME (import type exempt) ──
    {
      name: 'service-not-to-store-runtime',
      severity: 'error',
      from: { path: '^apps/web/src/features/([^/]+)/services/' },
      to: {
        path: '^apps/web/src/features/$1/stores/',
        dependencyTypesNot: ['type-only', 'type-import', 'pre-compilation-only'],
      },
    },
    // ── general ──
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'no-orphans',
      severity: 'warn',
      from: { orphan: true, pathNot: '\\.(test|spec)\\.[jt]sx?$|\\.d\\.ts$' },
      to: {},
    },
    { name: 'not-to-unresolvable', severity: 'error', from: {}, to: { couldNotResolve: true } },
    // copyleft guard — substring 'GPL' matches GPL/LGPL/AGPL
    { name: 'not-to-copyleft', severity: 'error', from: {}, to: { license: 'GPL' } },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^(apps/web/dist|coverage)/' }, // avoid cruising build output → false positives
    parser: 'swc', // TypeScript 7.0.x is unsupported by the tsc parser
    tsConfig: { fileName: 'tsconfig.json' },
    externalModuleResolutionStrategy: 'node_modules', // @scope/* → packages/* realpaths
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'], // ESM-only deps (vite, …)
    },
  },
};
