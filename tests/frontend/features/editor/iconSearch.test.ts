import { describe, expect, it } from "vite-plus/test";

import { filterStoreIcons } from "../../../../src/features/editor/iconSearch";
import type { StoreIcon } from "../../../../src/features/editor/iconStore";

const icon = (id: string, category: StoreIcon["category"] = "AWS", name = id): StoreIcon => ({
  id,
  name,
  category,
  aliases: ["cloud service"],
  source: "aws",
  url: `https://example.com/${id}.svg`,
});

describe("filterStoreIcons", () => {
  it("preserves order and the first matching instance across local and remote duplicates", () => {
    const first = icon("shared");
    const duplicate = icon("shared", "Logos");
    const last = icon("last");
    const result = filterStoreIcons([first, duplicate], [duplicate, last, last], "All", "");
    expect(result).toEqual([first, last]);
    expect(result[0]).toBe(first);
  });

  it("filters before deduplicating so excluded duplicates do not hide matching icons", () => {
    const excluded = icon("shared");
    const included = icon("shared", "Logos", "Matching logo");
    expect(filterStoreIcons([excluded, included], [], "Logos", "matching")).toEqual([included]);
  });

  it("matches local names, ids, categories and aliases case insensitively", () => {
    const local = icon("service:db", "AWS", "Database");
    for (const query of ["  DATABASE  ", "service:db", "aws", "CLOUD SERVICE", " "]) {
      expect(filterStoreIcons([local], [], "All", query)).toEqual([local]);
    }
    expect(filterStoreIcons([local], [], "All", "unknown")).toEqual([]);
  });

  it("trusts remote query matches while still filtering their category", () => {
    const local = icon("local");
    const remote = icon("remote", "Logos");
    expect(filterStoreIcons([local], [remote], "All", "provider match")).toEqual([remote]);
    expect(filterStoreIcons([], [remote], "AWS", "")).toEqual([]);
  });
});
