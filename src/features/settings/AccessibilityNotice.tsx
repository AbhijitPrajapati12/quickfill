import { useState } from "react";
import { api, errorText } from "../../api";

interface Props {
  /** Item edits that reopening QuickFill would lose. */
  unsaved: boolean;
}

/** macOS only: shown while QuickFill isn't allowed to paste or use short codes. */
export default function AccessibilityNotice({ unsaved }: Props) {
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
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
          Pasting and short codes won't work until you allow QuickFill under Accessibility in System
          Settings. On macOS 27.3 and later it's called System &amp; App Protection Override.
        </div>
        <div>
          Still see this after allowing it? Reopen QuickFill. If QuickFill was already on in that list,
          remove it from the list first.
        </div>
        {unsaved && <div>Save your changes before you reopen QuickFill.</div>}
        {error && <div className="error">{error}</div>}
      </div>
      <div className="notice-actions">
        <button disabled={unsaved} onClick={() => void run(api.reopenApp)}>
          Reopen QuickFill
        </button>
        <button className="primary" onClick={() => void run(api.openAccessibilitySettings)}>
          Open System Settings
        </button>
      </div>
    </div>
  );
}
