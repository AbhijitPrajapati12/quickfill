import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { api, errorText, type Item, type TotpPreview } from "../api";
import CodeInput from "./CodeInput";
import { decodeQrImage, labelFromLink, toTotpLink } from "./qr";

/** A live code, an error message for a bad key, or nothing yet. */
export type Preview = TotpPreview | string | undefined;

/** The 2FA secret of an item: its own `value`, or `secret` for password + 2FA. */
export const secretOf = (item: Item) => (item.kind === "passwordTotp" ? (item.secret ?? "") : item.value);

/** Refreshes the live code of every 2FA item each second, so it can be checked against a phone app. */
export function useTotpPreviews(items: Item[]): Record<string, Preview> {
  const [previews, setPreviews] = useState<Record<string, Preview>>({});
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      const next: Record<string, Preview> = {};
      await Promise.all(
        items
          .filter((i) => (i.kind === "totp" || i.kind === "passwordTotp") && secretOf(i).trim())
          .map(async (i) => {
            try {
              next[i.id] = await api.totpPreview(secretOf(i));
            } catch (err) {
              next[i.id] = errorText(err);
            }
          }),
      );
      if (!cancelled) setPreviews(next);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [items]);
  return previews;
}

interface Props {
  item: Item;
  preview: Preview;
  onChange: (patch: Partial<Item>) => void;
  /** Move / delete buttons, supplied by the list. */
  actions: ReactNode;
  labelRef?: Ref<HTMLInputElement>;
}

/**
 * One 2FA row of the items list ("totp" or "passwordTotp"): label, the live
 * code, short code and actions, with a key panel underneath for the password
 * and secret. For "passwordTotp" the item's `value` is the password and
 * `secret` the 2FA key; for "totp" the `value` is the key.
 */
export default function SecretItem({ item, preview, onChange, actions, labelRef }: Props) {
  const withPassword = item.kind === "passwordTotp";
  const secret = secretOf(item);
  const secretPatch = (s: string): Partial<Item> => (withPassword ? { secret: s } : { value: s });
  const valid = preview !== undefined && typeof preview !== "string";
  const complete = !!secret.trim() && (!withPassword || item.value !== "");

  const [keyOpen, setKeyOpen] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // New or incomplete entries always show their key fields.
  const panelOpen = keyOpen || !complete;

  const importQr = async (blob: Blob) => {
    try {
      const link = toTotpLink(await decodeQrImage(blob));
      onChange({ ...secretPatch(link), label: item.label.trim() ? item.label : labelFromLink(link) });
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  };

  /** A screenshot pasted anywhere in the entry is read as a QR code. */
  const onPaste = (e: React.ClipboardEvent) => {
    const blob = Array.from(e.clipboardData.items)
      .find((i) => i.type.startsWith("image/"))
      ?.getAsFile();
    if (blob) {
      e.preventDefault();
      void importQr(blob);
    }
  };

  const copy = async (code: string) => {
    try {
      // Copy exactly what the shortcut would paste.
      await navigator.clipboard.writeText(withPassword ? item.value + code : code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      // The clipboard can be refused; copying is only a convenience.
    }
  };

  return (
    <div className="item-block" onPaste={onPaste}>
      <div className="item-row secret">
        <input
          ref={labelRef}
          value={item.label}
          placeholder={withPassword ? "Work VPN" : "GitHub 2FA"}
          onChange={(e) => onChange({ label: e.target.value })}
        />
        <div className="secret-value">
          <Countdown preview={valid ? preview : null} />
          {valid ? (
            <button
              className={preview.remaining <= 5 ? "totp-code expiring" : "totp-code"}
              title={withPassword ? "Click to copy password + code" : "Click to copy"}
              onClick={() => copy(preview.code)}
            >
              {copied ? (
                "Copied"
              ) : (
                <>
                  {withPassword && <span className="totp-prefix">•••• +</span>}
                  {groupDigits(preview.code)}
                </>
              )}
            </button>
          ) : (
            <span className="totp-code placeholder">
              {typeof preview === "string" ? "Invalid key" : "––– –––"}
            </span>
          )}
          <span className="template-badge">{withPassword ? "Password + 2FA" : "2FA"}</span>
          <button
            className={panelOpen ? "cell-action active" : "cell-action"}
            title={withPassword ? "Change the password or secret key" : "Change the secret key"}
            disabled={!complete}
            onClick={() => setKeyOpen((o) => !o)}
          >
            {panelOpen && complete ? "Done" : "Edit"}
          </button>
        </div>
        <CodeInput
          code={item.code}
          placeholder={withPassword ? "vpn" : "2fa"}
          title="Short code"
          onChange={(code) => onChange({ code })}
        />
        <div className="row-actions">{actions}</div>
      </div>

      {panelOpen && (
        <div className="secret-panel">
          {withPassword && (
            <>
              <SecretInput
                value={item.value}
                placeholder="Password"
                shown={showPassword}
                onToggle={() => setShowPassword((s) => !s)}
                onChange={(v) => onChange({ value: v })}
              />
              <span />
              <span />
            </>
          )}
          <SecretInput
            value={secret}
            placeholder="2FA secret key or otpauth:// link"
            shown={showSecret}
            onToggle={() => setShowSecret((s) => !s)}
            onChange={(v) => onChange(secretPatch(v))}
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
              if (file) void importQr(file);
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
                Tip: snip the site's QR code with <kbd>Win</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>, then press{" "}
                <kbd>Ctrl</kbd>+<kbd>V</kbd> here.
              </>
            )}
          </p>
        </div>
      )}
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

/** "564935" → "564 935"; 7–8 digit codes split near the middle. */
function groupDigits(code: string): string {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}

/** A ring that empties as the current code runs out. */
function Countdown({ preview }: { preview: TotpPreview | null }) {
  const r = 9;
  const circumference = 2 * Math.PI * r;
  const fraction = preview ? preview.remaining / preview.period : 0;
  const expiring = preview !== null && preview.remaining <= 5;
  return (
    <svg
      className={expiring ? "countdown expiring" : "countdown"}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      role="img"
      aria-label={preview ? `${preview.remaining} seconds left` : "No code"}
    >
      <title>{preview ? `${preview.remaining}s left` : "No code"}</title>
      <circle className="countdown-track" cx="12" cy="12" r={r} />
      <circle
        className="countdown-fill"
        cx="12"
        cy="12"
        r={r}
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - fraction)}
        transform="rotate(-90 12 12)"
      />
    </svg>
  );
}
