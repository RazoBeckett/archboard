import type { StoreIcon, StoreTab } from "./iconStore";

export function filterStoreIcons(
  local: ReadonlyArray<StoreIcon>,
  remote: ReadonlyArray<StoreIcon>,
  sourceTab: StoreTab,
  query: string,
): Array<StoreIcon> {
  const normalized = query.trim().toLowerCase();
  const seen = new Set<string>();
  const result: Array<StoreIcon> = [];
  const include = (icon: StoreIcon) => {
    if (!seen.has(icon.id)) {
      seen.add(icon.id);
      result.push(icon);
    }
  };
  for (const icon of local) {
    if (
      (sourceTab === "All" || icon.category === sourceTab) &&
      (!normalized || [icon.name, icon.id, icon.category, ...icon.aliases].join(" ").toLowerCase().includes(normalized))
    ) {
      include(icon);
    }
  }
  // Remote results already match the query at the search provider.
  for (const icon of remote) {
    if (sourceTab === "All" || icon.category === sourceTab) {
      include(icon);
    }
  }
  return result;
}
