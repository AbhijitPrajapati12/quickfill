/**
 * Data shapes shared with the Rust backend (see `src-tauri/src/store.rs`,
 * `state.rs` and `transfer.rs`). Field names are camelCase on both sides.
 */

/**
 * - `text`: a one-line value.
 * - `template`: multi-line text (emails, notes).
 * - `totp`: a 2FA secret; pastes the current one-time code.
 * - `passwordTotp`: a password (`value`) plus a 2FA secret (`secret`); pastes
 *   the password followed by the code.
 */
export type ItemKind = "text" | "template" | "totp" | "passwordTotp";

export interface Item {
  id: string;
  label: string;
  /** The text to paste, or the password / 2FA secret for secret kinds. */
  value: string;
  /** Optional short code, always stored with its leading ":". */
  code?: string | null;
  /** Absent on items saved by old versions, which means `text`. */
  kind?: ItemKind;
  /** The 2FA secret of a `passwordTotp` item. */
  secret?: string | null;
}

export interface Settings {
  hotkey: string;
  autostart: boolean;
  codesEnabled: boolean;
  /** False until the first-run welcome screen has been answered. */
  onboarded: boolean;
}

/** What the backend returns from every command that reads or changes data. */
export interface Snapshot {
  items: Item[];
  settings: Settings;
  hotkeyError: string | null;
  /** macOS: QuickFill still needs the Accessibility permission. Always false on Windows. */
  needsAccessibility: boolean;
}

export interface TotpPreview {
  code: string;
  /** Seconds until the code changes. */
  remaining: number;
  /** Seconds each code lasts (usually 30). */
  period: number;
}

export type ImportMode = "merge" | "replace";

export interface ImportSummary {
  added: number;
  updated: number;
  /** Imported items whose short code clashed and was removed. */
  codesDropped: number;
}

export interface ImportResult {
  snapshot: Snapshot;
  summary: ImportSummary;
}
