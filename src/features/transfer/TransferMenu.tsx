import { useState } from "react";
import type { Snapshot } from "../../api";
import { MoreIcon } from "../../components/icons";
import DropdownMenu from "../../components/DropdownMenu";
import ExportDialog from "./ExportDialog";
import ImportDialog from "./ImportDialog";

interface Props {
  /** Called with the new data after an import. */
  onImported: (snapshot: Snapshot) => void;
  /** Called with a confirmation message after an export or import. */
  onNotice: (message: string) => void;
}

type Panel = "export" | "import" | null;

/** The "⋯" menu for moving all items to another PC through an encrypted file. */
export default function TransferMenu({ onImported, onNotice }: Props) {
  const [panel, setPanel] = useState<Panel>(null);

  return (
    <>
      <DropdownMenu
        label="Import or export"
        icon={<MoreIcon />}
        entries={[
          { label: "Import from file…", onSelect: () => setPanel("import") },
          { label: "Export to file…", onSelect: () => setPanel("export") },
        ]}
      />
      {panel === "export" && (
        <ExportDialog
          onClose={() => setPanel(null)}
          onDone={(message) => {
            setPanel(null);
            onNotice(message);
          }}
        />
      )}
      {panel === "import" && (
        <ImportDialog
          onClose={() => setPanel(null)}
          onDone={(snapshot, message) => {
            setPanel(null);
            onNotice(message);
            onImported(snapshot);
          }}
        />
      )}
    </>
  );
}
