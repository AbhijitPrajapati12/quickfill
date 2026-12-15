import type { ReactNode } from "react";

interface Props {
  /** Called when the user clicks outside the dialog. */
  onClose: () => void;
  children: ReactNode;
  /** Accessible name of the dialog; omit if it has a visible heading. */
  label?: string;
  /** Extra class for the dialog box (e.g. to widen it). */
  className?: string;
  /** Stack above other modals. */
  top?: boolean;
}

/** A centered dialog over a dimmed backdrop. */
export default function Modal({ onClose, children, label, className, top }: Props) {
  return (
    <div
      className={top ? "modal-backdrop top" : "modal-backdrop"}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={className ? `modal ${className}` : "modal"} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}
