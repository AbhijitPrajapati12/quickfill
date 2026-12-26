import { useEffect, useState } from "react";
import type { Item, ItemKind, Snapshot } from "../../api";
import { newItem } from "../../lib/items";
import { shortcutKey } from "../../lib/platform";
import AccessibilityNotice from "../settings/AccessibilityNotice";
import AddDialog from "./AddDialog";
import ItemsHeader from "./ItemsHeader";
import ItemsToolbar from "./ItemsToolbar";
import RowActions from "./RowActions";
import SecretRow from "./SecretRow";
import TextRow from "./TextRow";
import type { ItemFilter } from "./useItemFilter";
import type { ItemsEditor } from "./useItemsEditor";
import { useTotpPreviews } from "./useTotpPreviews";

interface Props {
  hotkey: string;
  /** Shows the notice about the missing macOS permission. */
  needsAccessibility: boolean;
  editor: ItemsEditor;
  filter: ItemFilter;
  onOpenSettings: () => void;
  /** Called with the new data after an import. */
  onImported: (snapshot: Snapshot) => void;
  /** Opens the full-page template editor. */
  onEditTemplate: (item: Item, isNew: boolean) => void;
}

/** The main page: search and filters, the ordered list of all items, and Save. */
export default function ItemsPage({
  hotkey,
  needsAccessibility,
  editor,
  filter,
  onOpenSettings,
  onImported,
  onEditTemplate,
}: Props) {
  const { items, dirty, saved, error, update, append, remove, swap, save } = editor;
  const { visible } = filter;
  const previews = useTotpPreviews(items);
  const [adding, setAdding] = useState(false);
  // Confirmation of the last export or import, shown under the header.
  const [notice, setNotice] = useState<string | null>(null);
  // The item just added, so its label can be focused and scrolled into view.
  const [focusId, setFocusId] = useState<string | null>(null);

  useEffect(() => {
    if (focusId) setFocusId(null);
  }, [focusId]);

  const focusNew = (id: string) => (el: HTMLInputElement | null) => {
    if (el && id === focusId) {
      el.focus();
      el.scrollIntoView({ block: "center" });
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shortcutKey(e) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (dirty) void save();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dirty, save]);

  const add = (kind: ItemKind) => {
    const item = newItem(kind);
    setAdding(false);
    // A new item must not be hidden by the current filter.
    filter.clear();
    if (kind === "template") {
      onEditTemplate(item, true);
    } else {
      append(item);
      setFocusId(item.id);
    }
  };

  /** Moves an item past its neighbor in the visible list, so the arrows work while filtering. */
  const move = (index: number, delta: number) => {
    const pos = visible.findIndex((v) => v.index === index);
    const target = visible[pos + delta]?.index;
    if (target !== undefined) swap(index, target);
  };

  return (
    <main className="manager">
      <ItemsHeader hotkey={hotkey} onOpenSettings={onOpenSettings} onImported={onImported} onNotice={setNotice} />

      {needsAccessibility && <AccessibilityNotice unsaved={dirty} />}

      {notice && (
        <div className="notice" role="status">
          <span>{notice}</span>
          <button className="subtle" aria-label="Dismiss" title="Dismiss" onClick={() => setNotice(null)}>
            ✕
          </button>
        </div>
      )}

      <section className="card">
        <ItemsToolbar
          items={items}
          query={filter.query}
          onQuery={filter.setQuery}
          filter={filter.filter}
          onFilter={filter.setFilter}
          onAdd={() => setAdding(true)}
        />
        <div className="items-head">
          <span>Label</span>
          <span>Value</span>
          <span>Short code</span>
          <span />
        </div>

        {items.length === 0 && <div className="empty">Nothing here yet. Press Add to create your first item.</div>}
        {items.length > 0 && visible.length === 0 && (
          <div className="empty">
            Nothing matches.{" "}
            <button className="link" onClick={filter.clear}>
              Clear search
            </button>
          </div>
        )}

        {visible.map(({ item, index }, pos) => {
          const actions = (
            <RowActions
              isFirst={pos === 0}
              isLast={pos === visible.length - 1}
              onMoveUp={() => move(index, -1)}
              onMoveDown={() => move(index, 1)}
              onDelete={() => remove(index)}
            />
          );
          return item.kind === "totp" || item.kind === "passwordTotp" ? (
            <SecretRow
              key={item.id}
              item={item}
              preview={previews[item.id]}
              onChange={(patch) => update(index, patch)}
              actions={actions}
              labelRef={focusNew(item.id)}
            />
          ) : (
            <TextRow
              key={item.id}
              item={item}
              onChange={(patch) => update(index, patch)}
              onEditTemplate={() => onEditTemplate(item, false)}
              actions={actions}
              labelRef={focusNew(item.id)}
            />
          );
        })}

        <div className="items-foot">
          <div className="save-area">
            {error && <span className="error inline">{error}</span>}
            {saved && !dirty && <span className="ok">Saved</span>}
            <button className="primary" disabled={!dirty} onClick={() => void save()}>
              Save
            </button>
          </div>
        </div>
      </section>

      {adding && <AddDialog onPick={add} onClose={() => setAdding(false)} />}
    </main>
  );
}
