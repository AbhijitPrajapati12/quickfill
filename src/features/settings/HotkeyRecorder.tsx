import { useEffect, useState } from "react";
import { displayHotkey, keyName } from "../../lib/hotkey";
import { isMac } from "../../lib/platform";

interface Props {
  value: string;
  onChange: (accel: string) => void;
}

/** A button that records the next key combination the user presses as the shortcut. */
export default function HotkeyRecorder({ value, onChange }: Props) {
  const [recording, setRecording] = useState(false);
  const [hint, setHint] = useState("");

  useEffect(() => {
    if (!recording) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecording(false);
        setHint("");
        return;
      }
      const key = keyName(e.code);
      if (!key) {
        setHint("Use a letter, number, F-key or Space with modifiers.");
        return;
      }
      if (!e.ctrlKey && !e.altKey && !e.metaKey) {
        setHint(
          isMac
            ? "Include Cmd, Ctrl or Option so it doesn't clash with normal typing."
            : "Include Ctrl, Alt or Win so it doesn't clash with normal typing.",
        );
        return;
      }
      const parts = [
        e.ctrlKey && "Ctrl",
        e.altKey && "Alt",
        e.shiftKey && "Shift",
        e.metaKey && "Super",
        key,
      ].filter(Boolean);
      setRecording(false);
      setHint("");
      onChange(parts.join("+"));
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recording, onChange]);

  return (
    <div className="hotkey">
      <button
        type="button"
        className={recording ? "hotkey-btn recording" : "hotkey-btn"}
        onClick={() => setRecording((r) => !r)}
        onBlur={() => setRecording(false)}
      >
        {recording ? "Press your shortcut… (Esc to cancel)" : displayHotkey(value)}
      </button>
      {hint && <span className="hotkey-hint">{hint}</span>}
    </div>
  );
}
