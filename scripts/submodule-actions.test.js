import assert from 'node:assert/strict';
import test from 'node:test';

import {loadYaml} from './release-train/yaml-loader.js';

const WORKFLOWS = {
    bootstrap: '.github/workflows/boostrap.yaml',
    updateSubmodules: '.github/workflows/update-submodules.yml',
    syncPackagesList: '.github/workflows/sync-packages-list.yml',
};

function loadWorkflow(path) {
    return loadYaml(path);
}

function workflowTrigger(workflow) {
    return workflow.on ?? workflow[true];
}

function stepNames(job) {
    return job.steps.map((step) => step.name);
}

function findStep(job, name) {
    return job.steps.find((step) => step.name === name);
}

test('bootstrap workflow runs npm bootstrap on submodule package changes', () => {
    const workflow = loadWorkflow(WORKFLOWS.bootstrap);
    const on = workflowTrigger(workflow);
    const job = workflow.jobs['run-npm-bootstrap'];

    assert.equal(workflow.name, 'Check packages');
    assert.ok(on.push.paths.includes('packages/**'));
    assert.ok(on.push.paths.includes('extensions/**'));
    assert.ok(job, 'run-npm-bootstrap job should exist');
    assert.equal(job['runs-on'], 'ubuntu-latest');
    assert.deepEqual(stepNames(job), [
        'Checkout',
        'Set up Node.js',
        'Install latest npm',
        'Run npm bootstrap',
    ]);

    const checkout = findStep(job, 'Checkout');
    assert.equal(checkout.uses, 'actions/checkout@v5');
    assert.equal(checkout.with['fetch-depth'], 0);

    const bootstrap = findStep(job, 'Run npm bootstrap');
    assert.equal(bootstrap.run, 'npm run bootstrap');
    assert.equal(bootstrap.env.USE_GIT_HTTP_ENDPOINTS, 'true');
});

test('update-submodules workflow updates submodules to their remote HEAD', () => {
    const workflow = loadWorkflow(WORKFLOWS.updateSubmodules);
    const on = workflowTrigger(workflow);
    const job = workflow.jobs['update-submodules'];

    assert.equal(workflow.name, 'Update Submodules');
    assert.ok(on.push.branches.includes('master'));
    assert.equal(on.schedule[0].cron, '30 21 * * *');
    assert.ok('workflow_dispatch' in on);
    assert.equal(job.permissions.contents, 'write');
    assert.ok(job.if.includes('github-actions[bot]'));
    assert.ok(String(workflow.concurrency.group).includes('update-submodules'));

    const names = stepNames(job);
    assert.ok(names.indexOf('Update submodules to remote HEAD') < names.indexOf('Regenerate deps-graph.json'));
    assert.ok(names.indexOf('Regenerate deps-graph.json') < names.indexOf('Push changes'));

    const update = findStep(job, 'Update submodules to remote HEAD');
    assert.ok(update.run.includes('git submodule update --init --recursive --remote'));

    const depsGraph = findStep(job, 'Regenerate deps-graph.json');
    assert.ok(depsGraph.run.includes('npm run deps-graph'));

    const push = findStep(job, 'Push changes');
    assert.ok(push.run.includes('git push'));
});

test('sync-packages-list workflow updates the package list on .gitmodules changes', () => {
    const workflow = loadWorkflow(WORKFLOWS.syncPackagesList);
    const on = workflowTrigger(workflow);
    const job = workflow.jobs['sync-packages-list'];

    assert.equal(workflow.name, 'Sync Packages List');
    assert.ok(on.push.branches.includes('master'));
    assert.ok(on.push.paths.includes('.gitmodules'));
    assert.ok('workflow_dispatch' in on);
    assert.equal(job.permissions.contents, 'write');

    const names = stepNames(job);
    assert.ok(names.includes('Extract packages list from .gitmodules'));
    assert.ok(names.includes('Update release-train.yml'));
    assert.ok(names.includes('Generate PULSE.md'));
    assert.ok(names.indexOf('Update release-train.yml') < names.indexOf('Commit release-train.yml and PULSE.md'));

    const extract = findStep(job, 'Extract packages list from .gitmodules');
    assert.ok(extract.run.includes('.gitmodules'));

    const update = findStep(job, 'Update release-train.yml');
    assert.ok(update.run.includes('scripts/sync-release-train-repos.js'));

    const pulse = findStep(job, 'Generate PULSE.md');
    assert.ok(pulse.run.includes('scripts/generate-pulse.js'));
});
