// Run with node tools/benchmark-diagram-layers.ts; no network or services.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

import { indexDiagramLayers, visibleLayerOrder } from "../src/features/editor/diagramLayers.ts";
import { logger } from "../src/lib/logger.ts";

type Item = { id: string; parentId?: string };
const nodes: Array<Item> = Array.from({ length: 2000 }, (_, index) => {
  const node: Item = { id: `node-${index}` };
  if (index % 20) {
    node.parentId = `node-${index - (index % 20)}`;
  }
  return node;
});
const edges = nodes.slice(0, -1).map((node, index) => ({ source: node.id, target: nodes[index + 1]?.id ?? "" }));
function before() {
  const order: Array<string> = [];
  const walk = (node: Item) => {
    order.push(node.id);
    nodes
      .filter((child) => child.parentId === node.id)
      .slice()
      .reverse()
      .forEach(walk);
  };
  nodes
    .filter((node) => !node.parentId)
    .slice()
    .reverse()
    .forEach(walk);
  const endpoints = edges.map((edge) => [
    nodes.find((node) => node.id === edge.source)?.id,
    nodes.find((node) => node.id === edge.target)?.id,
  ]);
  return { order, endpoints };
}
function after() {
  const layers = indexDiagramLayers(nodes);
  return {
    order: visibleLayerOrder(layers, {}, true),
    endpoints: edges.map((edge) => [layers.nodesById.get(edge.source)?.id, layers.nodesById.get(edge.target)?.id]),
  };
}
function measure(run: typeof before) {
  const samples = Array.from({ length: 7 }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  }).sort((a, b) => a - b);
  return samples[3];
}
assert.deepEqual(after(), before());
before();
after();
logger.log(
  JSON.stringify({
    nodes: nodes.length,
    edges: edges.length,
    beforeMedianMs: measure(before),
    afterMedianMs: measure(after),
  }),
);
