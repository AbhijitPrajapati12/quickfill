import type { Snapshot } from "../../api";
import { GearIcon } from "../../components/icons";
import { displayHotkey } from "../../lib/hotkey";
import TransferMenu from "../transfer/TransferMenu";

interface Props {
  hotkey: string;
  onOpenSettings: () => void;
  onImported: (snapshot: Snapshot) => void;
  onNotice: (message: string) => void;
}

/** Logo, title and usage hint of the main page, with the import/export menu and Settings button. */
export default function ItemsHeader({ hotkey, onOpenSettings, onImported, onNotice }: Props) {
  return (
    <header className="header">
      <img className="logo" src="/logo.png" alt="" />
      <div className="header-text">
        <h1>QuickFill</h1>
        <p className="subtitle">
          <span>
            Press <kbd>{displayHotkey(hotkey)}</kbd> in any text field,
          </span>{" "}
          <span>
            or type a short code starting with <kbd>:</kbd>, like <kbd>:gh</kbd>.
          </span>
        </p>
      </div>
      <div className="header-actions">
        <TransferMenu onImported={onImported} onNotice={onNotice} />
        <button className="subtle icon-button" onClick={onOpenSettings} aria-label="Settings" title="Settings">
          <GearIcon />
        </button>
      </div>
    </header>
  );
}
