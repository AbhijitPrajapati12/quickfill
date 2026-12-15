import { useState } from "react";
import { EyeIcon } from "./icons";

interface Props {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  /** What is being hidden, for the button's label. Defaults to "passphrase". */
  noun?: string;
}

/** A password input that stays hidden until the user clicks the eye button. */
export default function PasswordField({ value, placeholder, onChange, autoFocus, noun = "passphrase" }: Props) {
  const [shown, setShown] = useState(false);
  const label = `${shown ? "Hide" : "Show"} ${noun}`;
  return (
    <div className="password-field">
      <input
        type={shown ? "text" : "password"}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
      />
      <button
        type="button"
        className="eye"
        title={label}
        aria-label={label}
        aria-pressed={shown}
        onClick={() => setShown((v) => !v)}
      >
        <EyeIcon crossed={shown} />
      </button>
    </div>
  );
}
