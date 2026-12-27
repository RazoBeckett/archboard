import { describe, expect, it } from "vite-plus/test";

import { indexDiagramLayers, visibleLayerOrder } from "../../../../src/features/editor/diagramLayers";

const nodes = [
  { id: "first-root" },
  { id: "child-a", parentId: "frame" },
  { id: "frame" },
  { id: "child-b", parentId: "frame" },
  { id: "grandchild", parentId: "child-b" },
  { id: "orphan", parentId: "missing" },
];

describe("diagram layers", () => {
  it("keeps reversed root/sibling order and depth-first range-selection order", () => {
    const layers = indexDiagramLayers(nodes);
    expect(visibleLayerOrder(layers, {}, true)).toEqual(["frame", "child-b", "grandchild", "child-a", "first-root"]);
    expect(layers.roots[0]).toBe(nodes[2]);
    expect(layers.childrenByParent.get("frame")?.[0]).toBe(nodes[3]);
    expect(nodes.map((node) => node.id)).toEqual(["first-root", "child-a", "frame", "child-b", "grandchild", "orphan"]);
  });

  it("respects collapsed descendants and the collapsed diagram", () => {
    const layers = indexDiagramLayers(nodes);
    expect(visibleLayerOrder(layers, { "child-b": false }, true)).toEqual([
      "frame",
      "child-b",
      "child-a",
      "first-root",
    ]);
    expect(visibleLayerOrder(layers, { frame: false }, true)).toEqual(["frame", "first-root"]);
    expect(visibleLayerOrder(layers, {}, false)).toEqual([]);
  });

  it("keeps first-id lookup semantics and leaves missing endpoints unresolved", () => {
    const first = { id: "same", label: "first" };
    const layers = indexDiagramLayers([first, { id: "same", label: "last" }]);
    expect(layers.nodesById.get("same")).toBe(first);
    expect(layers.nodesById.get("missing")).toBeUndefined();
  });

  it("keeps empty-parent nodes as roots and handles an empty diagram", () => {
    expect(visibleLayerOrder(indexDiagramLayers([{ id: "root", parentId: "" }]), {}, true)).toEqual(["root"]);
    expect(visibleLayerOrder(indexDiagramLayers([]), {}, true)).toEqual([]);
  });
});
