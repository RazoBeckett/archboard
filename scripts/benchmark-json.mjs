import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { cpus, platform, arch } from "node:os";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { setImmediate } from "node:timers/promises";

// Keep the experimental native addon outside the app's dependency tree.
const require = createRequire(resolve(process.env.SIMDJSON_ROOT ?? ".", "package.json"));
const simdjson = require("simdjson");
const { version } = require("simdjson/package.json");
const SAMPLE_COUNT = 9;
const MAX_ITERATIONS = 256;
const BATCH_INPUT_BYTES = 4 * 1024 * 1024;
let sink;

assert.equal(typeof global.gc, "function", "Run through npm run bench:json to enable explicit GC.");

async function releasePreviousBatch() {
  // Native tape finalizers need GC and an event-loop turn between timed batches.
  sink = undefined;
  global.gc();
  await setImmediate();
}

function createDiagram(nodeCount) {
  return {
    nodes: Array.from({ length: nodeCount }, (_, index) => ({
      id: `service-${index}`,
      type: "shape",
      position: { x: (index % 20) * 240, y: Math.floor(index / 20) * 120 },
      style: { width: 160, height: 80 },
      data: { kind: "rectangle", label: `Service ${index} API 🚀 東京`, width: 160, height: 80 },
    })),
    edges: Array.from({ length: nodeCount - 1 }, (_, index) => ({
      id: `edge-${index}`,
      source: `service-${index}`,
      target: `service-${index + 1}`,
      sourceHandle: "right",
      targetHandle: "left-target",
      data: { route: "straight", arrow: "single", stroke: "#27576b", width: 2 },
    })),
  };
}

function materializeDiagram(text) {
  const tape = simdjson.lazyParse(text);
  return { nodes: tape.valueForKeyPath("nodes"), edges: tape.valueForKeyPath("edges") };
}

function timeBatch(run, iterations) {
  const start = performance.now();
  for (let index = 0; index < iterations; index++) {
    sink = run();
  }
  return performance.now() - start;
}

function summarize(samples) {
  const sorted = samples.toSorted((a, b) => a - b);
  return {
    medianMs: sorted[Math.floor(sorted.length / 2)],
    minMs: sorted[0],
    maxMs: sorted.at(-1),
    samplesMs: samples,
  };
}

async function benchmark(text) {
  const methods = [
    { name: "nativeFull", run: () => JSON.parse(text) },
    { name: "simdjsonFull", run: () => simdjson.parse(text) },
    { name: "simdjsonMaterialized", run: () => materializeDiagram(text) },
    { name: "nativeOneField", run: () => JSON.parse(text).nodes[0].data.label },
    { name: "simdjsonOneField", run: () => simdjson.lazyParse(text).valueForKeyPath("nodes[0].data.label") },
  ];
  // Bound allocation per batch, including tapes invisible to V8's heap accounting.
  const iterations = Math.min(MAX_ITERATIONS, Math.max(1, Math.floor(BATCH_INPUT_BYTES / Buffer.byteLength(text))));
  const measurements = [];
  for (const method of methods) {
    await releasePreviousBatch();
    timeBatch(method.run, iterations);
    measurements.push({ ...method, iterations, samples: [] });
  }

  // Rotate order each round so one method does not always get the first CPU slot.
  for (let round = 0; round < SAMPLE_COUNT; round++) {
    for (let offset = 0; offset < measurements.length; offset++) {
      await releasePreviousBatch();
      const method = measurements[(round + offset) % measurements.length];
      method.samples.push(timeBatch(method.run, method.iterations) / method.iterations);
    }
  }
  return Object.fromEntries(
    measurements.map((method) => [
      method.name,
      { iterationsPerSample: method.iterations, ...summarize(method.samples) },
    ]),
  );
}

function checkSemantics() {
  const probes = [
    { name: "null", text: "null" },
    { name: "primitive", text: "42" },
    { name: "unicode", text: '{"label":"API 🚀 東京"}' },
    { name: "duplicate keys", text: '{"label":"first","label":"last"}' },
    { name: "negative zero", text: '{"x":-0}' },
    { name: "own __proto__ property", text: '{"__proto__":{"custom":true}}' },
  ];
  return probes.map(({ name, text }) => {
    try {
      assert.deepStrictEqual(simdjson.parse(text), JSON.parse(text));
      return { name, matchesNative: true };
    } catch (error) {
      return { name, matchesNative: false, detail: error.message };
    }
  });
}

const workloads = [];
for (const nodeCount of [10, 100, 1000, 10_000]) {
  const diagram = createDiagram(nodeCount);
  for (const pretty of [false, true]) {
    const text = JSON.stringify(diagram, null, pretty ? 2 : undefined);
    assert.deepStrictEqual(simdjson.parse(text), diagram);
    assert.deepStrictEqual(materializeDiagram(text), diagram);
    assert.equal(simdjson.lazyParse(text).valueForKeyPath("nodes[0].data.label"), diagram.nodes[0].data.label);
    const results = await benchmark(text);
    workloads.push({
      nodeCount,
      edgeCount: diagram.edges.length,
      format: pretty ? "pretty" : "compact",
      bytes: Buffer.byteLength(text),
      results,
      fullParseSpeedup: results.nativeFull.medianMs / results.simdjsonFull.medianMs,
      materializedSpeedup: results.nativeFull.medianMs / results.simdjsonMaterialized.medianMs,
      oneFieldSpeedup: results.nativeOneField.medianMs / results.simdjsonOneField.medianMs,
    });
    process.stderr.write(`Benchmarked ${nodeCount} nodes, ${pretty ? "pretty" : "compact"}\n`);
  }
}

assert.notEqual(sink, undefined);
process.stdout.write(
  `${JSON.stringify(
    {
      environment: {
        node: process.version,
        simdjson: version,
        platform: platform(),
        arch: arch(),
        cpu: cpus()[0]?.model,
      },
      methodology: {
        sampleCount: SAMPLE_COUNT,
        maxIterationsPerSample: MAX_ITERATIONS,
        batchInputBytes: BATCH_INPUT_BYTES,
        warmup: "One untimed batch per method, using the same iteration count as measured batches",
        gc: "Explicit GC and an event-loop turn between every warm-up and sample, excluded from timings for all methods",
        speedup: "native median / simdjson median; below 1 means simdjson is slower",
        scope:
          "Synthetic diagrams; prebuilt strings; parsing only; excludes I/O, validation, rendering and addon startup",
        oneField: "Separate selective lookup experiment, not equivalent to returning a full diagram",
      },
      semantics: checkSemantics(),
      workloads,
    },
    null,
    2,
  )}\n`,
);
