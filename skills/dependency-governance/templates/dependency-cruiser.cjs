/** @type {import('dependency-cruiser').IConfiguration} */
// Known-good config for a layered pnpm monorepo. Adapt the layer `from`/`to`
// path regexes to your actual package layout before using.
module.exports = {
  forbidden: [
    // ── layer enforcement: apps/web -> packages/{domains -> modules -> core} ──
    {
      name: 'layer-core-is-leaf',
      comment: 'core must not import upper layers',
      severity: 'error',
      from: { path: '^packages/core' },
      to: { path: '^(packages/(modules|domains)|apps/web)' },
    },
    {
      name: 'layer-modules-below-domains',
      comment: 'modules must not import domains / apps-web',
      severity: 'error',
      from: { path: '^packages/modules' },
      to: { path: '^(packages/domains|apps/web)' },
    },
    {
      name: 'layer-domains-below-web',
      comment: 'domains must not import apps-web',
      severity: 'error',
      from: { path: '^packages/domains' },
      to: { path: '^apps/web' },
    },
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      from: {
        orphan: true,
        pathNot: '\\.(test|spec)\\.[jt]sx?$|\\.d\\.ts$',
      },
      to: {},
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],

  options: {
    doNotFollow: { path: 'node_modules' },
    // TypeScript 7.0.x is unsupported by the tsc parser -> parse with SWC
    parser: 'swc',
    tsConfig: { fileName: 'tsconfig.json' },
    externalModuleResolutionStrategy: 'node_modules',
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
  },
};
