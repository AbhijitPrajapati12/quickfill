import { useState } from "react";
import type { Snapshot } from "../../api";
import ExportDialog from "./ExportDialog";
import ImportDialog from "./ImportDialog";

interface Props {
  onImported: (snapshot: Snapshot) => void;
  /**
   * "row" is the "Move to another PC" row of the Settings page (export and
   * import). "welcome" is the first-run screen: a single Import button.
   */
  variant?: "row" | "welcome";
}

type Panel = "export" | "import" | null;

/** Moves all items to another PC through an encrypted file. */
export default function Transfer({ onImported, variant = "row" }: Props) {
  const welcome = variant === "welcome";
  const [panel, setPanel] = useState<Panel>(null);
  const [message, setMessage] = useState<string | null>(null);

  const open = (next: Panel) => {
    setPanel(next);
    setMessage(null);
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
            {message && <div className="transfer-message">{message}</div>}
          </div>
          <div className="transfer-actions">
            <button onClick={() => open("export")}>Export</button>
            <button onClick={() => open("import")}>Import</button>
          </div>
        </>
      )}

      {panel === "export" && (
        <ExportDialog
          onClose={() => setPanel(null)}
          onDone={(text) => {
            setPanel(null);
            setMessage(text);
          }}
        />
      )}
      {panel === "import" && (
        <ImportDialog
          welcome={welcome}
          onClose={() => setPanel(null)}
          onDone={(snapshot, text) => {
            setPanel(null);
            setMessage(text);
            onImported(snapshot);
          }}
        />
      )}
    </div>
  );
}
