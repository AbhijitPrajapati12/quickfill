import { useEffect, type ReactNode } from "react";
import type { ItemKind } from "../api";

interface Option {
  kind: ItemKind;
  name: string;
  description: string;
  icon: ReactNode;
}

const svg = (children: ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const OPTIONS: Option[] = [
  {
    kind: "text",
    name: "Text or link",
    description: "A link, email address, ID or any one-line value.",
    icon: svg(
      <>
        <path d="M4 7h16" />
        <path d="M4 12h16" />
        <path d="M4 17h10" />
      </>,
    ),
  },
  {
    kind: "template",
    name: "Template",
    description: "Multi-line text: an email, notes, a list of links.",
    icon: svg(
      <>
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5" />
        <path d="M9 13h6" />
        <path d="M9 17h4" />
      </>,
    ),
  },
  {
    kind: "totp",
    name: "2FA code",
    description: "Pastes the current one-time code, like an authenticator app.",
    icon: svg(
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>,
    ),
  },
  {
    kind: "passwordTotp",
    name: "Password + 2FA",
    description: "Pastes your password followed by the code, for VPN-style logins.",
    icon: svg(
      <>
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </>,
    ),
  },
];

interface Props {
  onPick: (kind: ItemKind) => void;
  onClose: () => void;
}

/** Asks which kind of item to add. */
export default function AddDialog({ onPick, onClose }: Props) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      const option = OPTIONS[Number(e.key) - 1];
      if (option) onPick(option.kind);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onPick, onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal add-dialog" role="dialog" aria-modal="true" aria-label="Add an item">
        <h2>What do you want to add?</h2>
        <div className="add-options">
          {OPTIONS.map((o, i) => (
            <button key={o.kind} className="add-option" onClick={() => onPick(o.kind)}>
              <span className="add-option-icon">{o.icon}</span>
              <span className="add-option-text">
                <span className="add-option-name">{o.name}</span>
                <span className="add-option-desc">{o.description}</span>
              </span>
              <kbd>{i + 1}</kbd>
            </button>
          ))}
        </div>
        <div className="modal-actions">
          <button className="subtle" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
