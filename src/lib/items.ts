import type { Item, ItemKind } from "../api";

/** Items saved by old versions have no `kind`; they are plain text. */
export const kindOf = (item: Item): ItemKind => item.kind ?? "text";

/** Kinds that hold secrets, which are never searched by value. */
export const isSecretKind = (kind?: ItemKind) => kind === "totp" || kind === "passwordTotp";

/** The 2FA secret of an item: its own `value`, or `secret` for password + 2FA. */
export const secretOf = (item: Item) => (item.kind === "passwordTotp" ? (item.secret ?? "") : item.value);

/** A blank item of the given kind, ready to be edited. */
export function newItem(kind: ItemKind): Item {
  const item: Item = { id: crypto.randomUUID(), label: "", value: "", code: "", kind };
  if (kind === "passwordTotp") item.secret = "";
  return item;
}

/** Whether an item matches a search. Passwords and 2FA keys are never searched. */
export function matchesQuery(item: Item, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const fields = [item.label, item.code ?? ""];
  if (!isSecretKind(item.kind)) fields.push(item.value);
  return fields.some((field) => field.toLowerCase().includes(q));
}
