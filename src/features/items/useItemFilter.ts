import { useMemo, useState } from "react";
import type { Item, ItemKind } from "../../api";
import { kindOf, matchesQuery } from "../../lib/items";

export type Filter = "all" | ItemKind;

export const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "text", label: "Text & links" },
  { id: "template", label: "Templates" },
  { id: "totp", label: "2FA" },
  { id: "passwordTotp", label: "Password + 2FA" },
];

/** An item with its position in the full (unfiltered) list. */
export interface VisibleItem {
  item: Item;
  index: number;
}

/** The search text and type filter, and the items they leave visible. */
export function useItemFilter(items: Item[]) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const visible = useMemo<VisibleItem[]>(
    () =>
      items
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => (filter === "all" || kindOf(item) === filter) && matchesQuery(item, query)),
    [items, query, filter],
  );

  const clear = () => {
    setQuery("");
    setFilter("all");
  };

  return { query, setQuery, filter, setFilter, visible, clear };
}

export type ItemFilter = ReturnType<typeof useItemFilter>;
