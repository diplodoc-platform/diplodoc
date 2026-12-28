import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { loadYaml } from './release-train/yaml-loader.js';

for (const [filename, job, command] of [
  ['update-submodules.yml', 'update-submodules', 'npm run deps-graph'],
  ['deps-graph-check.yml', 'deps-graph-check', 'npm run deps-graph:check'],
]) {
  test(`${filename} isolates YAML tooling from workspace dependencies`, () => {
    const workflow = loadYaml(
      new URL(`../.github/workflows/${filename}`, import.meta.url),
    );
    const steps = workflow.jobs[job].steps;
    const install = steps.find((step) => step.id === 'yaml-tools');
    assert.ok(install, 'expected a dedicated YAML tooling step');
    assert.match(
      install.run,
      /mktemp -d "\$RUNNER_TEMP\/diplodoc-yaml\.XXXXXX"/,
    );
    assert.match(install.run, /npm install --prefix "\$yaml_tools_dir"/);
    for (const flag of [
      '--no-save',
      '--package-lock=false',
      '--workspaces=false',
      '--ignore-scripts',
    ]) {
      assert.ok(install.run.includes(flag), `missing isolation flag: ${flag}`);
    }
    assert.doesNotMatch(install.run, /--legacy-peer-deps|--force/);
    assert.match(install.run, /node-path=\$yaml_tools_dir\/node_modules/);
    assert.match(install.run, /"\$GITHUB_OUTPUT"/);
    assert.equal(
      steps.find((step) => step.run === command)?.env?.NODE_PATH,
      '${{ steps.yaml-tools.outputs.node-path }}',
    );
  });
}

test('Update Submodules verifies the workspace lock before committing new pins', () => {
  const workflow = loadYaml(
    new URL('../.github/workflows/update-submodules.yml', import.meta.url),
  );
  const steps = workflow.jobs['update-submodules'].steps;
  const index = (name) => steps.findIndex((step) => step.name === name);
  const update = index('Update submodules to remote HEAD');
  const lock = index('Regenerate and verify the workspace lockfile');
  const commit = index('Check if there are changes');
  const push = index('Push changes');

  assert.ok(update >= 0 && update < lock && lock < commit && commit < push);
  assert.match(steps[lock].run, /git diff --quiet --ignore-submodules=dirty/);
  assert.match(steps[lock].run, /npm install --package-lock-only --ignore-scripts/);
  assert.match(steps[lock].run, /npm ci --ignore-scripts/);
  for (const check of [
    'npm ls @gravity-ui/page-constructor @gravity-ui/components @gravity-ui/uikit @gravity-ui/markdown-editor --all',
    'npm ls --workspaces --depth=0 markdown-it',
  ]) {
    assert.ok(steps[lock].run.indexOf(check) > steps[lock].run.indexOf('npm ci'));
  }
  assert.equal(steps[push].if, undefined, 'lockfile failure must block the push');
});

test('workspace i18next peers use the declared root TypeScript like standalone components', () => {
  const manifest = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  assert.ok(manifest.dependencies.typescript);
  for (const name of ['i18next', 'react-i18next']) {
    assert.ok(
      manifest.devDependencies[name],
      `${name} must be resolved at the root`,
    );
    assert.equal(manifest.overrides[name]?.typescript, '$typescript');
  }
});

test('workspace lock keeps the shared i18next packages and declared TypeScript', () => {
  const manifest = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  const { packages } = JSON.parse(
    readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'),
  );
  for (const name of ['i18next', 'react-i18next']) {
    assert.ok(
      packages[`node_modules/${name}`],
      `missing ${name} in workspace lock`,
    );
    assert.equal(
      packages[''].devDependencies[name],
      manifest.devDependencies[name],
    );
  }
  assert.equal(
    packages['node_modules/typescript'].version,
    manifest.dependencies.typescript,
  );
  for (const [location, entry] of Object.entries(packages)) {
    if (location.endsWith('/node_modules/typescript')) {
      assert.notEqual(
        entry.name,
        '@typescript/typescript6',
        `stale TypeScript alias: ${location}`,
      );
    }
  }
});

test('VSC uses the shared Gravity UI stack in the workspace lock', () => {
  const { packages } = JSON.parse(
    readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'),
  );
  for (const name of [
    '@gravity-ui/components',
    '@gravity-ui/markdown-editor',
    '@gravity-ui/page-constructor',
    '@gravity-ui/uikit',
  ]) {
    assert.ok(packages['packages/vsc'].dependencies[name], name);
    assert.ok(packages[`node_modules/${name}`], `missing shared ${name}`);
    assert.equal(
      packages[`packages/vsc/node_modules/${name}`],
      undefined,
      `VSC shadows the shared ${name}`,
    );
  }
});
