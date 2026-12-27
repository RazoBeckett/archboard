// Run with node tools/benchmark-icon-search.ts; no network or services.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

import { filterStoreIcons } from "../src/features/editor/iconSearch.ts";
import type { StoreIcon, StoreTab } from "../src/features/editor/iconStore.ts";

function previousFilter(local: Array<StoreIcon>, remote: Array<StoreIcon>, tab: StoreTab, query: string) {
  const normalized = query.trim().toLowerCase();
  const filtered = local.filter(
    (icon) =>
      (tab === "All" || icon.category === tab) &&
      (!normalized ||
        [icon.name, icon.id, icon.category, ...icon.aliases].join(" ").toLowerCase().includes(normalized)),
  );
  const combined = [...filtered, ...remote.filter((icon) => tab === "All" || icon.category === tab)];
  return combined.filter((icon, index, all) => all.findIndex((candidate) => candidate.id === icon.id) === index);
}

const measure = (run: () => Array<StoreIcon>) => {
  const samples = Array.from({ length: 7 }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  }).sort((a, b) => a - b);
  return samples[3];
};

const local: Array<StoreIcon> = Array.from({ length: 6000 }, (_, index) => ({
  id: `icon:${index}`,
  name: `Cloud service ${index}`,
  category: index % 2 ? "Logos" : "AWS",
  aliases: ["cloud", "service"],
  source: "aws",
  url: `https://example.com/${index}.svg`,
}));
const remote = local.slice(0, 100);
for (const query of ["", "cloud", "unmatched"]) {
  const before = () => previousFilter(local, remote, "All", query);
  const after = () => filterStoreIcons(local, remote, "All", query);
  assert.deepEqual(after(), before());
  before();
  after();
  // eslint-disable-next-line no-console -- Explicitly invoked local benchmark output.
  console.log(
    JSON.stringify({
      query,
      local: local.length,
      remote: remote.length,
      beforeMedianMs: measure(before),
      afterMedianMs: measure(after),
    }),
  );
}
