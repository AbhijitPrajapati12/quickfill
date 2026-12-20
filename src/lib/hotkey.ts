import { isMac } from "./platform";

/** Shows "Super" (the shortcut plugin's name for the Windows/Command key) as "Win", or as "Cmd" (and "Alt" as "Option") on macOS. */
export const displayHotkey = (accel: string) =>
  isMac ? accel.replace(/Super/g, "Cmd").replace(/Alt/g, "Option") : accel.replace(/Super/g, "Win");

/** Maps `KeyboardEvent.code` to the shortcut plugin's key names, or null if unsupported. */
export function keyName(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
  if (code === "Space") return "Space";
  return null;
}
