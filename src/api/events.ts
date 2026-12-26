import { listen } from "@tauri-apps/api/event";
import type { Snapshot } from "./types";

/** Subscribes to a backend event and returns a function that unsubscribes. */
function subscribe(event: string, handler: (snapshot: Snapshot) => void): () => void {
  const unlisten = listen<Snapshot>(event, ({ payload }) => handler(payload));
  return () => {
    void unlisten.then((stop) => stop());
  };
}

/** Something changed outside the window, e.g. "Pause short codes" in the tray menu or a macOS permission. */
export const onDataChanged = (handler: (snapshot: Snapshot) => void) => subscribe("data:changed", handler);

/** The hotkey opened the picker; the payload carries the latest items. */
export const onPickerOpen = (handler: (snapshot: Snapshot) => void) => subscribe("picker:open", handler);
