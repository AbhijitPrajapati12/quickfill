import { useEffect, type ReactNode } from "react";
import type { ItemKind } from "../../api";
import { ClockIcon, LockIcon, TemplateIcon, TextIcon } from "../../components/icons";
import Modal from "../../components/Modal";

interface Option {
  kind: ItemKind;
  name: string;
  description: string;
  icon: ReactNode;
}

const OPTIONS: Option[] = [
  {
    kind: "text",
    name: "Text or link",
    description: "A link, email address, ID or any one-line value.",
    icon: <TextIcon />,
  },
  {
    kind: "template",
    name: "Template",
    description: "Multi-line text: an email, notes, a list of links.",
    icon: <TemplateIcon />,
  },
  {
    kind: "totp",
    name: "2FA code",
    description: "Pastes the current one-time code, like an authenticator app.",
    icon: <ClockIcon />,
  },
  {
    kind: "passwordTotp",
    name: "Password + 2FA",
    description: "Pastes your password followed by the code, for VPN-style logins.",
    icon: <LockIcon />,
  },
];

interface Props {
  onPick: (kind: ItemKind) => void;
  onClose: () => void;
}

/** Asks which kind of item to add. Keys 1–4 pick an option, Esc closes. */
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
    <Modal onClose={onClose} className="add-dialog" label="Add an item">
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
    </Modal>
  );
}
