import { GearIcon } from "../../components/icons";
import { displayHotkey } from "../../lib/hotkey";

interface Props {
  hotkey: string;
  onOpenSettings: () => void;
}

/** Logo, title and usage hint of the main page, with the Settings button. */
export default function ItemsHeader({ hotkey, onOpenSettings }: Props) {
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
      <button className="subtle gear" onClick={onOpenSettings} aria-label="Settings" title="Settings">
        <GearIcon />
      </button>
    </header>
  );
}
