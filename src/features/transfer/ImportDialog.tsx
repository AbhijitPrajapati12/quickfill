import { useRef, useState } from "react";
import { api, errorText, type ImportMode, type ImportSummary, type Snapshot } from "../../api";
import BusyButton from "../../components/BusyButton";
import Modal from "../../components/Modal";
import PasswordField from "../../components/PasswordField";

interface Props {
  /**
   * On the first-run screen there is nothing to keep, so the import replaces
   * the starter items without asking and the merge/replace choice is hidden.
   */
  welcome?: boolean;
  onClose: () => void;
  /** Called with the new data and a confirmation message once the import succeeded. */
  onDone: (snapshot: Snapshot, message: string) => void;
}

function summaryText({ added, updated, codesDropped }: ImportSummary): string {
  const parts = [`${added} added`, `${updated} updated`];
  if (codesDropped > 0) {
    parts.push(`${codesDropped} short code${codesDropped === 1 ? "" : "s"} removed because they clashed`);
  }
  return `Import completed successfully: ${parts.join(", ")}.`;
}

/** Picks an export file, asks for its passphrase and merges or replaces the current items. */
export default function ImportDialog({ welcome = false, onClose, onDone }: Props) {
  const [passphrase, setPassphrase] = useState("");
  const [mode, setMode] = useState<ImportMode>(welcome ? "replace" : "merge");
  const [fileText, setFileText] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setFileText(await file.text());
    setError(null);
  };

  const run = async () => {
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
      onDone(snapshot, summaryText(summary));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} top>
      <h2>Import from file</h2>
      <p className="setting-desc">Choose a QuickFill export file and enter the passphrase it was created with.</p>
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
      <PasswordField placeholder="Passphrase" value={passphrase} onChange={setPassphrase} autoFocus />
      {!welcome && (
        <div className="mode-options">
          <ModeOption checked={mode === "merge"} onSelect={() => setMode("merge")} name="Merge">
            keep my current items and add these
          </ModeOption>
          <ModeOption checked={mode === "replace"} onSelect={() => setMode("replace")} name="Replace">
            remove my current items first
          </ModeOption>
        </div>
      )}
      {error && <div className="error">{error}</div>}
      <div className="modal-actions">
        <button className="subtle" onClick={onClose}>
          Cancel
        </button>
        <BusyButton busy={busy} busyLabel="Importing…" onClick={run}>
          Import
        </BusyButton>
      </div>
    </Modal>
  );
}

function ModeOption(props: { checked: boolean; onSelect: () => void; name: string; children: string }) {
  return (
    <label>
      <input type="radio" name="import-mode" checked={props.checked} onChange={props.onSelect} />
      <span>
        <b>{props.name}</b>
        <span className="setting-desc"> {props.children}</span>
      </span>
    </label>
  );
}
