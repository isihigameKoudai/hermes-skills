#!/usr/bin/env node
/**
 * Discover every *.tla.ts under the given roots and run tla (tla-ts) on each.
 * Exits nonzero if any model violates an invariant (exit 12) or errors,
 * matching the behaviour of a test runner.
 *
 * usage: node script/verify-tla.mjs   (wire as root `"verify:tla"`)
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOTS = ['apps', 'packages']; // adjust to the repo's source dirs
const SKIP = new Set(['node_modules', 'dist', 'build', '.git', 'coverage']);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      yield* walk(path);
    } else if (name.endsWith('.tla.ts')) {
      yield path;
    }
  }
}

const models = ROOTS.flatMap((root) =>
  existsSync(root) ? [...walk(root)] : [],
).sort();

if (models.length === 0) {
  console.log('No *.tla.ts files found.');
  process.exit(0);
}

const exe = process.platform === 'win32' ? 'tla.cmd' : 'tla';
const bin = resolve('node_modules', '.bin', exe);
const tla = existsSync(bin) ? bin : 'tla';

let failed = 0;
for (const model of models) {
  console.log(`\n\u25b6 tla ${model}`);
  const { status, error } = spawnSync(tla, [model], { stdio: 'inherit' });
  if (error) {
    console.error(`\u2717 ${model}: failed to run tla: ${error.message}`);
    failed += 1;
  } else if ((status ?? 1) !== 0) {
    console.error(`\u2717 ${model}: exit ${status}`);
    failed += 1;
  }
}

if (failed > 0) {
  console.error(`\n${failed}/${models.length} model(s) failed.`);
  process.exit(1);
}
console.log(`\n\u2713 ${models.length} model(s) checked, no violations.`);
