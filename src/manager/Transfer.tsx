import { useRef, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { api, errorText, type ImportMode, type Snapshot } from "../api";

interface Props {
  onImported: (s: Snapshot) => void;
  /**
   * "row" is the Settings row (export and import). "welcome" is the first-run
   * screen: one Import button that replaces the starter items without asking.
   */
  variant?: "row" | "welcome";
}

const MIN_PASSPHRASE = 8;

type Panel = "export" | "import" | null;

export default function Transfer({ onImported, variant = "row" }: Props) {
  const welcome = variant === "welcome";
  const [panel, setPanel] = useState<Panel>(null);
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mode, setMode] = useState<ImportMode>(welcome ? "replace" : "merge");
  const [fileText, setFileText] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const open = (next: Panel) => {
    setPanel(next === panel ? null : next);
    setPassphrase("");
    setConfirm("");
    setFileText(null);
    setFileName("");
    setError(null);
    setMessage(null);
  };

  const doExport = async () => {
    if (passphrase.length < MIN_PASSPHRASE) {
      return setError(`Use a passphrase of at least ${MIN_PASSPHRASE} characters.`);
    }
    if (passphrase !== confirm) return setError("The passphrases don't match.");
    try {
      // Let the user pick the folder and file name, like "Save as".
      const path = await save({
        title: "Save QuickFill export",
        defaultPath: `quickfill-export-${new Date().toISOString().slice(0, 10)}.quickfill`,
        filters: [{ name: "QuickFill export", extensions: ["quickfill"] }],
      });
      if (!path) return; // cancelled: keep the dialog open
      setBusy(true);
      await api.exportItems(passphrase, path);
      // Done: close the dialog and confirm on the settings row.
      setPanel(null);
      setPassphrase("");
      setConfirm("");
      setError(null);
      setMessage(`Exported to ${path}. Keep the file and passphrase safe: together they unlock your passwords and 2FA secrets.`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setFileText(await file.text());
    setError(null);
    setMessage(null);
  };

  const doImport = async () => {
    if (fileText === null) return setError("Choose an export file first.");
    if (!passphrase) return setError("Enter the passphrase you used when exporting.");
    if (
      !welcome &&
      mode === "replace" &&
      !window.confirm("Replace all your current items with the ones in this file? This can't be undone.")
    ) {
      return;
    }
    setBusy(true);
    try {
      const { snapshot, summary } = await api.importItems(fileText, passphrase, mode);
      onImported(snapshot);
      const parts = [`${summary.added} added`, `${summary.updated} updated`];
      if (summary.codesDropped > 0) {
        parts.push(`${summary.codesDropped} short code${summary.codesDropped === 1 ? "" : "s"} removed because they clashed`);
      }
      // Done: close the dialog and confirm on the settings row.
      setPanel(null);
      setMessage(`Import completed successfully: ${parts.join(", ")}.`);
      setError(null);
      setPassphrase("");
      setFileText(null);
      setFileName("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={welcome ? "welcome-import" : "setting transfer"}>
      {welcome ? (
        <button className="primary big" onClick={() => open("import")}>
          Import from a file
        </button>
      ) : (
        <>
          <div>
            <div className="setting-title">Move to another PC</div>
            <div className="setting-desc">Export everything to a file, or import one from another computer.</div>
            {message && !panel && <div className="transfer-message">{message}</div>}
          </div>
          <div className="transfer-actions">
            <button onClick={() => open("export")}>Export</button>
            <button onClick={() => open("import")}>Import</button>
          </div>
        </>
      )}

      {panel && (
        <div className="modal-backdrop top" onMouseDown={(e) => e.target === e.currentTarget && open(null)}>
          <div className="modal" role="dialog" aria-modal="true">
            <h2>{panel === "export" ? "Export to file" : "Import from file"}</h2>
            <p className="setting-desc">
              {panel === "export"
                ? "Saves all your items, including passwords and 2FA secrets, to a file protected by a passphrase. Import it on another PC to bring everything across."
                : "Choose a QuickFill export file and enter the passphrase it was created with."}
            </p>
            {panel === "import" && (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".quickfill,application/json"
                  hidden
                  onChange={(e) => {
                    void pickFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <div className="file-pick">
                  <button onClick={() => fileInput.current?.click()}>Choose file…</button>
                  <span className="setting-desc file-name">{fileName || "No file chosen"}</span>
                </div>
              </>
            )}
            <PasswordField
              placeholder={panel === "export" ? "Choose a passphrase (8+ characters)" : "Passphrase"}
              value={passphrase}
              onChange={setPassphrase}
              autoFocus
            />
            {panel === "export" && (
              <PasswordField placeholder="Repeat passphrase" value={confirm} onChange={setConfirm} />
            )}
            {panel === "import" && !welcome && (
              <div className="mode-options">
                <label>
                  <input type="radio" name="import-mode" checked={mode === "merge"} onChange={() => setMode("merge")} />
                  <span>
                    <b>Merge</b>
                    <span className="setting-desc"> keep my current items and add these</span>
                  </span>
                </label>
                <label>
                  <input
                    type="radio"
                    name="import-mode"
                    checked={mode === "replace"}
                    onChange={() => setMode("replace")}
                  />
                  <span>
                    <b>Replace</b>
                    <span className="setting-desc"> remove my current items first</span>
                  </span>
                </label>
              </div>
            )}
            {error && <div className="error">{error}</div>}
            {message && <div className="transfer-message">{message}</div>}
            <div className="modal-actions">
              <button className="subtle" onClick={() => open(null)}>
                {message ? "Close" : "Cancel"}
              </button>
              <button
                className="primary"
                aria-busy={busy}
                onClick={() => !busy && (panel === "export" ? doExport() : doImport())}
              >
                {busy && <span className="spinner" aria-hidden="true" />}
                {busy ? (panel === "export" ? "Exporting…" : "Importing…") : panel === "export" ? "Export" : "Import"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** A password input that is hidden until the user clicks the eye button. */
function PasswordField(props: {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="password-field">
      <input
        type={shown ? "text" : "password"}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(e) => props.onChange(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        autoFocus={props.autoFocus}
      />
      <button
        type="button"
        className="eye"
        title={shown ? "Hide passphrase" : "Show passphrase"}
        aria-label={shown ? "Hide passphrase" : "Show passphrase"}
        aria-pressed={shown}
        onClick={() => setShown((v) => !v)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {shown && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
}
