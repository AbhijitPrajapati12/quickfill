import { useState } from "react";
import { api, errorText, type Snapshot } from "../../api";
import { isMac } from "../../lib/platform";
import AccessibilityNotice from "./AccessibilityNotice";
import HotkeyRecorder from "./HotkeyRecorder";

interface Props {
  snapshot: Snapshot;
  /** The items page has edits that are not saved yet. */
  unsavedItems: boolean;
  onUpdate: (s: Snapshot) => void;
  onClose: () => void;
}

export default function SettingsPage({ snapshot, unsavedItems, onUpdate, onClose }: Props) {
  const { settings, hotkeyError, needsAccessibility } = snapshot;
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<Snapshot>) => {
    try {
      onUpdate(await action());
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <main className="manager">
      <header className="header">
        <button className="subtle back" onClick={onClose}>
          ← Back
        </button>
        <h1>Settings</h1>
      </header>

      {needsAccessibility && <AccessibilityNotice unsaved={unsavedItems} />}

      <section className="card settings">
        <div className="setting">
          <div>
            <div className="setting-title">Popup shortcut</div>
            <div className="setting-desc">Press it in any text field to open the picker.</div>
          </div>
          <HotkeyRecorder
            value={settings.hotkey}
            onChange={(accel) => run(() => api.setHotkey(accel))}
          />
        </div>

        <label className="setting">
          <div>
            <div className="setting-title">Short codes</div>
            <div className="setting-desc">Type a code like :gh anywhere to replace it with its value.</div>
          </div>
          <input
            type="checkbox"
            className="switch"
            checked={settings.codesEnabled}
            onChange={(e) => run(() => api.setCodesEnabled(e.target.checked))}
          />
        </label>

        <label className="setting">
          <div>
            <div className="setting-title">{isMac ? "Open at login" : "Start with Windows"}</div>
            <div className="setting-desc">
              Launch quietly into the {isMac ? "menu bar" : "tray"} when you sign in.
            </div>
          </div>
          <input
            type="checkbox"
            className="switch"
            checked={settings.autostart}
            onChange={(e) => run(() => api.setAutostart(e.target.checked))}
          />
        </label>

        {(error ?? hotkeyError) && <div className="error">{error ?? hotkeyError}</div>}
      </section>
    </main>
  );
}
