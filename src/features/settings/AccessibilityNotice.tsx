import { useState } from "react";
import { api, errorText } from "../../api";

/** macOS only: shown while QuickFill isn't allowed to paste or use short codes. */
export default function AccessibilityNotice() {
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    try {
      await api.openAccessibilitySettings();
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <div className="notice permission" role="alert">
      <div>
        <div className="setting-title">QuickFill needs your permission</div>
        <div>
          Pasting and short codes won't work until you allow QuickFill under Accessibility. If it's already
          on there, remove it from the list and reopen QuickFill.
        </div>
        {error && <div className="error">{error}</div>}
      </div>
      <button className="primary" onClick={() => void open()}>
        Open System Settings
      </button>
    </div>
  );
}
