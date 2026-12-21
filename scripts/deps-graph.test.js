#!/usr/bin/env node
/**
 * Minimal tests for deps-graph (node --test scripts/deps-graph.test.js)
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDepsGraph, shortId } from './deps-graph.js';

test('shortId strips scope', () => {
  assert.equal(shortId('@diplodoc/cli'), 'cli');
});

test('the dependency graph omits the generation timestamp', () => {
  assert.equal(Object.hasOwn(buildDepsGraph(), 'generatedAt'), false);
});

test('cli depends on color-extension in graph', () => {
  const graph = buildDepsGraph();
  const edge = graph.edges.find(
    (e) => e.fromShort === 'cli' && e.toShort === 'color-extension',
  );
  assert.ok(edge, 'expected cli --> color-extension edge');
  assert.equal(edge.type, 'prod');
});

test('topoOrder places utils before transform when both present', () => {
  const graph = buildDepsGraph();
  const ui = graph.topoOrder.indexOf('utils');
  const ti = graph.topoOrder.indexOf('transform');
  if (ui >= 0 && ti >= 0) {
    assert.ok(ui < ti, 'utils should precede transform in topo order');
  }
});

test('vsc included via release-train.yml npm alias', () => {
  const graph = buildDepsGraph();
  const vsc = graph.nodes.find((n) => n.repo === 'vsc');
  assert.ok(vsc, 'expected vsc node from release-train.yml');
  assert.equal(vsc.npm, '@diplodoc/vsc');
});

test('Tabs waits for Directive and Utils as runtime dependencies', () => {
  const graph = buildDepsGraph();
  const tabs = graph.topoOrder.indexOf('tabs-extension');
  assert.ok(tabs >= 0);

  for (const dependency of ['directive', 'utils']) {
    const edges = graph.edges.filter(
      (edge) => edge.fromShort === 'tabs-extension' && edge.toShort === dependency,
    );
    assert.deepEqual(edges.map((edge) => edge.type), ['prod']);
    const upstream = graph.topoOrder.indexOf(dependency);
    assert.ok(upstream >= 0 && upstream < tabs, `${dependency} should precede Tabs`);
  }
});
