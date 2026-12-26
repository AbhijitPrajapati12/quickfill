import { invoke } from "@tauri-apps/api/core";
import type { ImportMode, ImportResult, Item, Snapshot, TotpPreview } from "./types";

/** One typed function per `#[tauri::command]` in `src-tauri/src/commands/`. */
export const api = {
  getData: () => invoke<Snapshot>("get_data"),
  saveItems: (items: Item[]) => invoke<Snapshot>("save_items", { items }),
  setHotkey: (accel: string) => invoke<Snapshot>("set_hotkey", { accel }),
  setAutostart: (enabled: boolean) => invoke<Snapshot>("set_autostart", { enabled }),
  setCodesEnabled: (enabled: boolean) => invoke<Snapshot>("set_codes_enabled", { enabled }),
  finishOnboarding: () => invoke<Snapshot>("finish_onboarding"),
  openAccessibilitySettings: () => invoke<void>("open_accessibility_settings"),
  reopenApp: () => invoke<void>("reopen_app"),
  pasteItem: (id: string) => invoke<void>("paste_item", { id }),
  hidePicker: () => invoke<void>("hide_picker"),
  totpPreview: (secret: string) => invoke<TotpPreview>("totp_preview", { secret }),
  exportItems: (passphrase: string, path: string) => invoke<void>("export_items", { passphrase, path }),
  importItems: (text: string, passphrase: string, mode: ImportMode) =>
    invoke<ImportResult>("import_items", { text, passphrase, mode }),
};

/** Tauri rejects with the Rust error string; normalize anything else. */
export function errorText(e: unknown): string {
  return typeof e === "string" ? e : e instanceof Error ? e.message : String(e);
}
