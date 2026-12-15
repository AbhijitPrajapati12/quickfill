import { useState, type ClipboardEvent, type ReactNode, type Ref } from "react";
import { errorText, type Item, type TotpPreview } from "../../api";
import { groupDigits } from "../../lib/format";
import { secretOf } from "../../lib/items";
import { decodeQrImage, labelFromLink, toTotpLink } from "../../lib/qr";
import CodeInput from "./CodeInput";
import SecretPanel from "./SecretPanel";
import type { Preview } from "./useTotpPreviews";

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
export default function SecretRow({ item, preview, onChange, actions, labelRef }: Props) {
  const withPassword = item.kind === "passwordTotp";
  const secret = secretOf(item);
  const valid = preview !== undefined && typeof preview !== "string";
  const complete = !!secret.trim() && (!withPassword || item.value !== "");

  const [keyOpen, setKeyOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // New or incomplete entries always show their key fields.
  const panelOpen = keyOpen || !complete;

  const importQr = async (blob: Blob) => {
    try {
      const link = toTotpLink(await decodeQrImage(blob));
      const patch: Partial<Item> = withPassword ? { secret: link } : { value: link };
      onChange({ ...patch, label: item.label.trim() ? item.label : labelFromLink(link) });
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  };

  /** A screenshot pasted anywhere in the entry is read as a QR code. */
  const onPaste = (e: ClipboardEvent) => {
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
          <span className="kind-badge">{withPassword ? "Password + 2FA" : "2FA"}</span>
          <button
            className={panelOpen ? "cell-action active" : "cell-action"}
            title={withPassword ? "Change the password or secret key" : "Change the secret key"}
            disabled={!complete}
            onClick={() => setKeyOpen((open) => !open)}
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
        <SecretPanel
          item={item}
          preview={preview}
          error={error}
          onChange={onChange}
          onImportQr={(file) => void importQr(file)}
        />
      )}
    </div>
  );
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
