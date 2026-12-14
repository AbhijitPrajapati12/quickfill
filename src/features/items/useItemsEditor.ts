import { useCallback, useState } from "react";
import { api, errorText, type Item, type Snapshot } from "../../api";

/**
 * The editable copy of the saved items: edits stay local until `save` is
 * called, so the user can change many rows and write them once.
 *
 * @param onSaved receives the snapshot the backend returns after a save.
 */
export function useItemsEditor(onSaved: (snapshot: Snapshot) => void) {
  const [items, setItems] = useState<Item[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Replaces the list with freshly loaded or imported items and clears pending edits. */
  const reset = useCallback((next: Item[]) => {
    setItems(next);
    setDirty(false);
    setSaved(false);
    setError(null);
  }, []);

  const edit = useCallback((next: Item[]) => {
    setItems(next);
    setDirty(true);
    setSaved(false);
  }, []);

  const update = (index: number, patch: Partial<Item>) =>
    edit(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  const append = (item: Item) => edit([...items, item]);

  const remove = (index: number) => edit(items.filter((_, i) => i !== index));

  /** Swaps two items by their index in the full list. */
  const swap = (a: number, b: number) => {
    const next = [...items];
    [next[a], next[b]] = [next[b], next[a]];
    edit(next);
  };

  /** Writes `list` and adopts what the backend stored. Throws the backend's message on failure. */
  const persist = useCallback(
    async (list: Item[]) => {
      const snapshot = await api.saveItems(list);
      onSaved(snapshot);
      reset(snapshot.items);
      setSaved(true);
    },
    [onSaved, reset],
  );

  const save = useCallback(async () => {
    try {
      await persist(items);
    } catch (e) {
      setError(errorText(e));
    }
  }, [items, persist]);

  /** Saves one item (added or replaced), together with any other pending edits. */
  const saveItem = async (draft: Item) => {
    const exists = items.some((i) => i.id === draft.id);
    const list = exists ? items.map((i) => (i.id === draft.id ? draft : i)) : [...items, draft];
    try {
      await persist(list);
    } catch (e) {
      throw errorText(e);
    }
  };

  return { items, dirty, saved, error, reset, update, append, remove, swap, save, saveItem };
}

export type ItemsEditor = ReturnType<typeof useItemsEditor>;
