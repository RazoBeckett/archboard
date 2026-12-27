type LayerNode = { readonly id: string; readonly parentId?: string };

export function indexDiagramLayers<T extends LayerNode>(nodes: ReadonlyArray<T>) {
  const roots: Array<T> = [];
  const childrenByParent = new Map<string, Array<T>>();
  const nodesById = new Map<string, T>();
  for (const node of nodes) {
    if (!nodesById.has(node.id)) {
      nodesById.set(node.id, node);
    }
    if (!node.parentId) {
      roots.push(node);
    }
    // Keep all parent keys, including empty strings, consistent with the previous equality filter.
    if (node.parentId !== undefined) {
      const siblings = childrenByParent.get(node.parentId);
      if (siblings) {
        siblings.push(node);
      } else {
        childrenByParent.set(node.parentId, [node]);
      }
    }
  }
  roots.reverse();
  for (const siblings of childrenByParent.values()) {
    siblings.reverse();
  }
  return { roots, childrenByParent, nodesById };
}

export function visibleLayerOrder<T extends LayerNode>(
  layers: ReturnType<typeof indexDiagramLayers<T>>,
  expanded: Readonly<Record<string, boolean>>,
  canvasExpanded: boolean,
): Array<string> {
  const order: Array<string> = [];
  const walk = (node: T) => {
    order.push(node.id);
    if (expanded[node.id] !== false) {
      layers.childrenByParent.get(node.id)?.forEach(walk);
    }
  };
  if (canvasExpanded) {
    layers.roots.forEach(walk);
  }
  return order;
}
