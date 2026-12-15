import { useEffect, useRef, useState, type ReactNode } from "react";

interface Entry {
  label: string;
  onSelect: () => void;
}

interface Props {
  /** Accessible name and tooltip of the button that opens the menu. */
  label: string;
  /** The icon shown on that button. */
  icon: ReactNode;
  entries: Entry[];
}

/** An icon button that opens a small menu below it. Closes on pick, outside click or Esc. */
export default function DropdownMenu({ label, icon, entries }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="menu" ref={root}>
      <button
        className="subtle icon-button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {icon}
      </button>
      {open && (
        <div className="menu-list" role="menu">
          {entries.map((entry) => (
            <button
              key={entry.label}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                entry.onSelect();
              }}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
