import { useRef, useState } from "react";
import type { Item } from "../../api";
import { secretOf } from "../../lib/items";
import { isMac } from "../../lib/platform";
import type { Preview } from "./useTotpPreviews";

interface Props {
  item: Item;
  preview: Preview;
  /** A QR import error to show instead of the usual tip. */
  error: string | null;
  onChange: (patch: Partial<Item>) => void;
  onImportQr: (file: File) => void;
}

/** The key fields under a 2FA row: password (for Password + 2FA), secret key, and QR import. */
export default function SecretPanel({ item, preview, error, onChange, onImportQr }: Props) {
  const withPassword = item.kind === "passwordTotp";
  const [showSecret, setShowSecret] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <div className="secret-panel">
      {withPassword && (
        <>
          <SecretInput
            value={item.value}
            placeholder="Password"
            shown={showPassword}
            onToggle={() => setShowPassword((s) => !s)}
            onChange={(value) => onChange({ value })}
          />
          <span />
          <span />
        </>
      )}
      <SecretInput
        value={secretOf(item)}
        placeholder="2FA secret key or otpauth:// link"
        shown={showSecret}
        onToggle={() => setShowSecret((s) => !s)}
        onChange={(value) => onChange(withPassword ? { secret: value } : { value })}
      />
      <span className="twofa-or">or</span>
      <button onClick={() => fileInput.current?.click()}>Import QR image</button>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onImportQr(file);
        }}
      />
      <p className="twofa-tip">
        {error ? (
          <span className="error">{error}</span>
        ) : typeof preview === "string" ? (
          <span className="error">{preview}</span>
        ) : (
          <>
            {withPassword && "Both are required. "}
            {isMac ? (
              <>
                Tip: copy the site's QR code with <kbd>Cmd</kbd>+<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>4</kbd>,
                then press <kbd>Cmd</kbd>+<kbd>V</kbd> here.
              </>
            ) : (
              <>
                Tip: snip the site's QR code with <kbd>Win</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>, then press{" "}
                <kbd>Ctrl</kbd>+<kbd>V</kbd> here.
              </>
            )}
          </>
        )}
      </p>
    </div>
  );
}

/** A masked input with a Show/Hide toggle. */
function SecretInput(props: {
  value: string;
  placeholder: string;
  shown: boolean;
  onToggle: () => void;
  onChange: (value: string) => void;
}) {
  return (
    <div className="secret-field">
      <input
        type={props.shown ? "text" : "password"}
        value={props.value}
        placeholder={props.placeholder}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => props.onChange(e.target.value)}
      />
      {props.value && (
        <button className="icon" title={props.shown ? "Hide" : "Show"} onClick={props.onToggle}>
          {props.shown ? "Hide" : "Show"}
        </button>
      )}
    </div>
  );
}
