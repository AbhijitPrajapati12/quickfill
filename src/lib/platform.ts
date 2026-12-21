/** True when running on macOS (the UI otherwise assumes Windows). */
export const isMac = navigator.userAgent.includes("Mac");

/** The app-shortcut modifier: Cmd on macOS, Ctrl on Windows. */
export const shortcutKey = (e: KeyboardEvent) => (isMac ? e.metaKey : e.ctrlKey);
