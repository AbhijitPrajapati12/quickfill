import { useState } from "react";
import { api, errorText, type Snapshot } from "../../api";
import ImportDialog from "../transfer/ImportDialog";

interface Props {
  /** Called with the new data after an import (which also ends the welcome screen). */
  onImported: (s: Snapshot) => void;
  /** Called with the new data after the user skips. */
  onSkipped: (s: Snapshot) => void;
}

/** Shown the first time QuickFill runs: bring your data from another PC, or start fresh. */
export default function Welcome({ onImported, onSkipped }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const skip = async () => {
    try {
      onSkipped(await api.finishOnboarding());
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <main className="welcome">
      <img className="welcome-logo" src="/logo.png" alt="" />
      <h1>Welcome to QuickFill</h1>
      <p className="welcome-text">
        Paste your saved links, snippets and 2FA codes anywhere with a hotkey or a short code.
      </p>

      <div className="welcome-card">
        <h2>Moving from another PC?</h2>
        <p className="setting-desc">
          Import the file you exported from QuickFill there, and all your items, passwords and 2FA codes come
          across. You'll need the passphrase you chose when exporting.
        </p>
        <div className="welcome-import">
          <button className="primary big" onClick={() => setImporting(true)}>
            Import from a file
          </button>
        </div>
      </div>

      <button className="welcome-skip" onClick={skip}>
        Skip, I'm starting fresh
      </button>
      {error && <div className="error">{error}</div>}
      {importing && <ImportDialog welcome onClose={() => setImporting(false)} onDone={(snapshot) => onImported(snapshot)} />}
    </main>
  );
}
