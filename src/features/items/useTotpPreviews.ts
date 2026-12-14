import { useEffect, useState } from "react";
import { api, errorText, type Item, type TotpPreview } from "../../api";
import { isSecretKind, secretOf } from "../../lib/items";

/** A live code, an error message for a bad key, or nothing yet. */
export type Preview = TotpPreview | string | undefined;

/** Refreshes the live code of every 2FA item each second, so it can be checked against a phone app. */
export function useTotpPreviews(items: Item[]): Record<string, Preview> {
  const [previews, setPreviews] = useState<Record<string, Preview>>({});

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      const next: Record<string, Preview> = {};
      await Promise.all(
        items
          .filter((item) => isSecretKind(item.kind) && secretOf(item).trim())
          .map(async (item) => {
            try {
              next[item.id] = await api.totpPreview(secretOf(item));
            } catch (err) {
              next[item.id] = errorText(err);
            }
          }),
      );
      if (!cancelled) setPreviews(next);
    };
    void tick();
    const timer = window.setInterval(tick, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [items]);

  return previews;
}
