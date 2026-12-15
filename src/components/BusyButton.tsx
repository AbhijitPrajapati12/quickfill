import type { ReactNode } from "react";

interface Props {
  busy: boolean;
  /** Label while busy, e.g. "Exporting…". */
  busyLabel: string;
  onClick: () => void;
  children: ReactNode;
}

/**
 * A primary button that shows a spinner while work is running. It stays
 * enabled (so it keeps its look and focus) but ignores clicks while busy.
 */
export default function BusyButton({ busy, busyLabel, onClick, children }: Props) {
  return (
    <button className="primary" aria-busy={busy} onClick={() => !busy && onClick()}>
      {busy && <span className="spinner" aria-hidden="true" />}
      {busy ? busyLabel : children}
    </button>
  );
}
