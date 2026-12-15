import type { ReactNode, Ref } from "react";
import type { Item } from "../../api";
import { lineCount } from "../../lib/format";
import CodeInput from "./CodeInput";

interface Props {
  item: Item;
  onChange: (patch: Partial<Item>) => void;
  /** Opens the full-page editor; used by templates only. */
  onEditTemplate: () => void;
  /** Move / delete buttons, supplied by the list. */
  actions: ReactNode;
  labelRef?: Ref<HTMLInputElement>;
}

/** One row for a "text" (one-line value) or "template" (multi-line, edited on its own page) item. */
export default function TextRow({ item, onChange, onEditTemplate, actions, labelRef }: Props) {
  const isTemplate = item.kind === "template";
  return (
    <div className="item-block">
      <div className={isTemplate ? "item-row template" : "item-row"}>
        <input
          ref={labelRef}
          value={item.label}
          placeholder={isTemplate ? "Follow-up email" : "GitHub"}
          onChange={(e) => onChange({ label: e.target.value })}
        />
        {isTemplate ? (
          <button className="template-summary" title="Open the template editor" onClick={onEditTemplate}>
            <span className="template-preview">
              {item.value.split("\n").find((line) => line.trim()) || "Empty — click to write"}
            </span>
            <span className="template-lines">{lineCount(item.value)}</span>
            <span className="cell-action">Edit</span>
          </button>
        ) : (
          <input
            value={item.value}
            placeholder="https://github.com/you"
            spellCheck={false}
            onChange={(e) => onChange({ value: e.target.value })}
          />
        )}
        <CodeInput
          code={item.code}
          placeholder={isTemplate ? "mail" : "gh"}
          onChange={(code) => onChange({ code })}
        />
        <div className="row-actions">{actions}</div>
      </div>
    </div>
  );
}
