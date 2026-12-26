import { useEffect, useState } from "react";
import { api, onDataChanged, type Item, type Snapshot } from "../../api";
import ItemsPage from "../items/ItemsPage";
import TemplateEditor from "../items/TemplateEditor";
import { useItemFilter } from "../items/useItemFilter";
import { useItemsEditor } from "../items/useItemsEditor";
import SettingsPage from "../settings/SettingsPage";
import Welcome from "../welcome/Welcome";

/** Which full-window page of the manager is showing. */
type View =
  | { name: "items" }
  | { name: "settings" }
  | { name: "template"; item: Item; isNew: boolean };

/** The main window: loads the data and switches between its pages. */
export default function ManagerApp() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [view, setView] = useState<View>({ name: "items" });
  const editor = useItemsEditor(setSnapshot);
  const filter = useItemFilter(editor.items);
  const { reset } = editor;

  useEffect(() => {
    void api.getData().then((data) => {
      setSnapshot(data);
      reset(data.items);
    });
    // Settings can change from the tray menu, and the permission in System
    // Settings; keep unsaved item edits intact.
    return onDataChanged(({ settings, needsAccessibility }) =>
      setSnapshot((prev) => (prev ? { ...prev, settings, needsAccessibility } : prev)),
    );
  }, [reset]);

  // An import replaces the saved list, so the editable list must follow it.
  const imported = (next: Snapshot) => {
    setSnapshot(next);
    reset(next.items);
  };

  if (!snapshot) return null;

  if (!snapshot.settings.onboarded) {
    return <Welcome onImported={imported} onSkipped={setSnapshot} />;
  }

  switch (view.name) {
    case "settings":
      return (
        <SettingsPage
          snapshot={snapshot}
          unsavedItems={editor.dirty}
          onUpdate={setSnapshot}
          onClose={() => setView({ name: "items" })}
        />
      );
    case "template":
      return (
        <TemplateEditor
          key={view.item.id}
          initial={view.item}
          isNew={view.isNew}
          onSave={async (draft) => {
            await editor.saveItem(draft);
            setView({ name: "items" });
          }}
          onCancel={() => setView({ name: "items" })}
        />
      );
    case "items":
      return (
        <ItemsPage
          hotkey={snapshot.settings.hotkey}
          needsAccessibility={snapshot.needsAccessibility}
          editor={editor}
          filter={filter}
          onOpenSettings={() => setView({ name: "settings" })}
          onImported={imported}
          onEditTemplate={(item, isNew) => setView({ name: "template", item, isNew })}
        />
      );
  }
}
