import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { api, errorText, type Item, type ItemKind, type Snapshot } from "../api";
import AddDialog from "./AddDialog";
import CodeInput from "./CodeInput";
import SecretItem, { useTotpPreviews } from "./SecretItem";
import Settings from "./Settings";
import TemplateEditor from "./TemplateEditor";
import Welcome from "./Welcome";
import { displayHotkey } from "./HotkeyRecorder";

type Filter = "all" | ItemKind;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "text", label: "Text & links" },
  { id: "template", label: "Templates" },
  { id: "totp", label: "2FA" },
  { id: "passwordTotp", label: "Password + 2FA" },
];

const kindOf = (item: Item): ItemKind => item.kind ?? "text";

/** Whether an item matches the search. Passwords and 2FA keys are never searched. */
function matches(item: Item, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const kind = kindOf(item);
  const fields = [item.label, item.code ?? ""];
  if (kind === "text" || kind === "template") fields.push(item.value);
  return fields.some((f) => f.toLowerCase().includes(q));
}

export default function Manager() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  // The item just added, so its label can be focused and scrolled into view.
  const [focusId, setFocusId] = useState<string | null>(null);
  const previews = useTotpPreviews(items);
  // The template open in the full-page editor, if any.
  const [editing, setEditing] = useState<{ item: Item; isNew: boolean } | null>(null);

  useEffect(() => {
    api.getData().then((s) => {
      setSnapshot(s);
      setItems(s.items);
    });
    // Settings can change from the tray menu; keep unsaved item edits intact.
    const unlisten = listen<Snapshot>("data:changed", ({ payload }) =>
      setSnapshot((prev) => (prev ? { ...prev, settings: payload.settings } : payload)),
    );
    return () => {
      unlisten.then((f) => f());
    };
  }, []);

  // An import replaces the saved list, so the editable list must follow it.
  const imported = (next: Snapshot) => {
    setSnapshot(next);
    setItems(next.items);
    setDirty(false);
    setSaved(false);
  };

  const edit = (next: Item[]) => {
    setItems(next);
    setDirty(true);
    setSaved(false);
  };

  const update = (index: number, patch: Partial<Item>) =>
    edit(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  const add = (kind: ItemKind) => {
    const item: Item = { id: crypto.randomUUID(), label: "", value: "", code: "", kind };
    if (kind === "passwordTotp") item.secret = "";
    setAdding(false);
    // A new item must not be hidden by the current filter.
    setQuery("");
    setFilter("all");
    if (kind === "template") {
      setEditing({ item, isNew: true });
    } else {
      edit([...items, item]);
      setFocusId(item.id);
    }
  };

  useEffect(() => {
    if (focusId) setFocusId(null);
  }, [focusId]);

  const focusNew = (id: string) => (el: HTMLInputElement | null) => {
    if (el && id === focusId) {
      el.focus();
      el.scrollIntoView({ block: "center" });
    }
  };

  // Items shown under the current search and filter, with their place in the full list.
  const visible = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => (filter === "all" || kindOf(item) === filter) && matches(item, query));

  /** Moves an item past its neighbor in the visible list, so arrows work while filtering. */
  const move = (index: number, delta: number) => {
    const pos = visible.findIndex((v) => v.index === index);
    const target = visible[pos + delta]?.index;
    if (target === undefined) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    edit(next);
  };

  const persist = async (list: Item[]) => {
    const s = await api.saveItems(list);
    setSnapshot(s);
    setItems(s.items);
    setDirty(false);
    setError(null);
    setSaved(true);
  };

  const save = useCallback(async () => {
    try {
      await persist(items);
    } catch (e) {
      setError(errorText(e));
    }
  }, [items, snapshot]);

  /** Saves the template page's draft (and any other pending edits), then returns to the list. */
  const saveTemplate = async (draft: Item) => {
    const exists = items.some((i) => i.id === draft.id);
    const list = exists ? items.map((i) => (i.id === draft.id ? draft : i)) : [...items, draft];
    try {
      await persist(list);
    } catch (e) {
      throw errorText(e);
    }
    setEditing(null);
  };

  useEffect(() => {
    if (editing) return; // The template page handles its own shortcuts.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (dirty) save();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dirty, save, editing]);

  if (!snapshot) return null;

  if (!snapshot.settings.onboarded) {
    return <Welcome onImported={imported} onSkipped={setSnapshot} />;
  }

  if (showSettings) {
    return (
      <Settings
        snapshot={snapshot}
        onUpdate={setSnapshot}
        onImported={imported}
        onClose={() => setShowSettings(false)}
      />
    );
  }

  if (editing) {
    return (
      <TemplateEditor
        key={editing.item.id}
        initial={editing.item}
        isNew={editing.isNew}
        onSave={saveTemplate}
        onCancel={() => setEditing(null)}
      />
    );
  }

  return (
    <main className="manager">
      <header className="header">
        <img className="logo" src="/logo.png" alt="" />
        <div className="header-text">
          <h1>QuickFill</h1>
          <p className="subtitle">
            <span>
              Press <kbd>{displayHotkey(snapshot.settings.hotkey)}</kbd> in any text field,
            </span>{" "}
            <span>
              or type a short code starting with <kbd>:</kbd>, like <kbd>:gh</kbd>.
            </span>
          </p>
        </div>
        <button
          className="subtle gear"
          onClick={() => setShowSettings(true)}
          aria-label="Settings"
          title="Settings"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </header>

      <section className="card">
        <div className="toolbar">
          <div className="search-row">
            <div className="search">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="text"
                value={query}
                placeholder="Search by label, short code or text"
                spellCheck={false}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              />
              {query && (
                <button className="search-clear" title="Clear search" onClick={() => setQuery("")}>
                  ✕
                </button>
              )}
            </div>
            <button className="primary add-button" onClick={() => setAdding(true)}>
              + Add
            </button>
          </div>
          <div className="chips" role="group" aria-label="Filter by type">
            {FILTERS.map((f) => {
              const count = f.id === "all" ? items.length : items.filter((i) => kindOf(i) === f.id).length;
              return (
                <button
                  key={f.id}
                  className={filter === f.id ? "chip active" : "chip"}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                  <span className="chip-count">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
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
            <button
              className="link"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
            >
              Clear search
            </button>
          </div>
        )}
        {visible.map(({ item, index }, pos) => {
          const isTemplate = item.kind === "template";
          const actions = (
            <>
              <button title="Move up" disabled={pos === 0} onClick={() => move(index, -1)}>
                ↑
              </button>
              <button title="Move down" disabled={pos === visible.length - 1} onClick={() => move(index, 1)}>
                ↓
              </button>
              <button
                title="Delete"
                className="danger"
                onClick={() => edit(items.filter((_, i) => i !== index))}
              >
                ✕
              </button>
            </>
          );
          if (item.kind === "totp" || item.kind === "passwordTotp") {
            return (
              <SecretItem
                key={item.id}
                item={item}
                preview={previews[item.id]}
                onChange={(patch) => update(index, patch)}
                actions={actions}
                labelRef={focusNew(item.id)}
              />
            );
          }
          return (
            <div className="item-block" key={item.id}>
              <div className={isTemplate ? "item-row template" : "item-row"}>
                <input
                  ref={focusNew(item.id)}
                  value={item.label}
                  placeholder={isTemplate ? "Follow-up email" : "GitHub"}
                  onChange={(e) => update(index, { label: e.target.value })}
                />
                {isTemplate ? (
                  <button
                    className="template-summary"
                    title="Open the template editor"
                    onClick={() => setEditing({ item, isNew: false })}
                  >
                    <span className="template-preview">
                      {item.value.split("\n").find((l) => l.trim()) || "Empty — click to write"}
                    </span>
                    <span className="template-lines">{lineCount(item.value)}</span>
                    <span className="cell-action">Edit</span>
                  </button>
                ) : (
                  <input
                    value={item.value}
                    placeholder="https://github.com/you"
                    spellCheck={false}
                    onChange={(e) => update(index, { value: e.target.value })}
                  />
                )}
                <CodeInput
                  code={item.code}
                  placeholder={isTemplate ? "mail" : "gh"}
                  onChange={(code) => update(index, { code })}
                />
                <div className="row-actions">{actions}</div>
              </div>
            </div>
          );
        })}
        <div className="items-foot">
          <div className="save-area">
            {error && <span className="error inline">{error}</span>}
            {saved && !dirty && <span className="ok">Saved</span>}
            <button className="primary" disabled={!dirty} onClick={save}>
              Save
            </button>
          </div>
        </div>
      </section>

      {adding && <AddDialog onPick={add} onClose={() => setAdding(false)} />}
    </main>
  );
}

function lineCount(value: string): string {
  const n = value === "" ? 0 : value.split("\n").length;
  return n === 1 ? "1 line" : `${n} lines`;
}
