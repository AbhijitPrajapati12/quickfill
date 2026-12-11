import { useRef, useState } from "react";
import { api, errorText, type ImportMode, type Snapshot } from "../api";

interface Props {
  onUpdate: (s: Snapshot) => void;
}

const MIN_PASSPHRASE = 8;

type Panel = "export" | "import" | null;

export default function Transfer({ onUpdate }: Props) {
  const [panel, setPanel] = useState<Panel>(null);
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mode, setMode] = useState<ImportMode>("merge");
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
    setBusy(true);
    try {
      const text = await api.exportItems(passphrase);
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `quickfill-export-${new Date().toISOString().slice(0, 10)}.quickfill`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setError(null);
      setMessage("Export saved. Keep the file and passphrase safe: together they unlock your passwords and 2FA secrets.");
      setPassphrase("");
      setConfirm("");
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
      mode === "replace" &&
      !window.confirm("Replace all your current items with the ones in this file? This can't be undone.")
    ) {
      return;
    }
    setBusy(true);
    try {
      const { snapshot, summary } = await api.importItems(fileText, passphrase, mode);
      onUpdate(snapshot);
      const parts = [`${summary.added} added`, `${summary.updated} updated`];
      if (summary.codesDropped > 0) {
        parts.push(`${summary.codesDropped} short code${summary.codesDropped === 1 ? "" : "s"} removed because they clashed`);
      }
      setMessage(`Import complete: ${parts.join(", ")}.`);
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
    <div className="transfer">
      <div className="setting">
        <div>
          <div className="setting-title">Move to another PC</div>
          <div className="setting-desc">
            Export everything (including passwords and 2FA secrets) to a passphrase-protected file, then import it on
            the other computer.
          </div>
        </div>
        <div className="row-actions">
          <button onClick={() => open("export")} className={panel === "export" ? "subtle active" : "subtle"}>
            Export…
          </button>
          <button onClick={() => open("import")} className={panel === "import" ? "subtle active" : "subtle"}>
            Import…
          </button>
        </div>
      </div>

      {panel && (
        <div className="transfer-panel">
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
              <div className="setting-desc">
                <button onClick={() => fileInput.current?.click()}>Choose file…</button>{" "}
                {fileName || "No file chosen"}
              </div>
            </>
          )}
          <input
            type="password"
            placeholder={panel === "export" ? "Choose a passphrase" : "Passphrase"}
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            autoComplete="off"
          />
          {panel === "export" && (
            <input
              type="password"
              placeholder="Repeat passphrase"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="off"
            />
          )}
          {panel === "import" && (
            <div className="setting-desc">
              <label>
                <input type="radio" checked={mode === "merge"} onChange={() => setMode("merge")} /> Merge with my
                current items
              </label>{" "}
              <label>
                <input type="radio" checked={mode === "replace"} onChange={() => setMode("replace")} /> Replace my
                current items
              </label>
            </div>
          )}
          <div>
            <button className="primary" disabled={busy} onClick={panel === "export" ? doExport : doImport}>
              {panel === "export" ? "Export" : "Import"}
            </button>
          </div>
        </div>
      )}

      {error && <div className="error">{error}</div>}
      {message && <div className="setting-desc">{message}</div>}
    </div>
  );
}
