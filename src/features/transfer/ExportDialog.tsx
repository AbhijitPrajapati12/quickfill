import { useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { api, errorText } from "../../api";
import BusyButton from "../../components/BusyButton";
import Modal from "../../components/Modal";
import PasswordField from "../../components/PasswordField";
import { MIN_PASSPHRASE } from "./constants";

interface Props {
  onClose: () => void;
  /** Called with a confirmation message once the file is written. */
  onDone: (message: string) => void;
}

/** Asks for a passphrase and a file location, then writes an encrypted export. */
export default function ExportDialog({ onClose, onDone }: Props) {
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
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
      onDone(
        `Exported to ${path}. Keep the file and passphrase safe: together they unlock your passwords and 2FA secrets.`,
      );
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} top>
      <h2>Export to file</h2>
      <p className="setting-desc">
        Saves all your items, including passwords and 2FA secrets, to a file protected by a passphrase. Import it on
        another PC to bring everything across.
      </p>
      <PasswordField placeholder="Choose a passphrase (8+ characters)" value={passphrase} onChange={setPassphrase} autoFocus />
      <PasswordField placeholder="Repeat passphrase" value={confirm} onChange={setConfirm} />
      {error && <div className="error">{error}</div>}
      <div className="modal-actions">
        <button className="subtle" onClick={onClose}>
          Cancel
        </button>
        <BusyButton busy={busy} busyLabel="Exporting…" onClick={run}>
          Export
        </BusyButton>
      </div>
    </Modal>
  );
}
