// On-device search history for the public partner directory. Never sent to
// the server: just a small list of the shopper's own recent searches kept in
// localStorage so the laptop/phone can suggest them again.

export const PARTNER_HISTORY_KEY = "ntangopos.partner-searches.v1";
export const PARTNER_HISTORY_LIMIT = 6;

export interface HistoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function defaultHistoryStorage(): HistoryStorage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readPartnerHistory(storage: HistoryStorage | null): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(PARTNER_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean: string[] = [];
    for (const entry of parsed) {
      if (typeof entry !== "string") continue;
      const trimmed = entry.trim().slice(0, 80);
      if (trimmed.length === 0) continue;
      if (clean.some((item) => item.toLowerCase() === trimmed.toLowerCase())) continue;
      clean.push(trimmed);
      if (clean.length >= PARTNER_HISTORY_LIMIT) break;
    }
    return clean;
  } catch {
    return [];
  }
}

/** Add a search to the front of the history (dedup case-insensitively) and persist. */
export function pushPartnerHistory(
  storage: HistoryStorage | null,
  query: string,
): string[] {
  const trimmed = query.trim().slice(0, 80);
  if (!trimmed) return readPartnerHistory(storage);
  const existing = readPartnerHistory(storage);
  const next = [
    trimmed,
    ...existing.filter((item) => item.toLowerCase() !== trimmed.toLowerCase()),
  ].slice(0, PARTNER_HISTORY_LIMIT);
  if (storage) {
    try {
      storage.setItem(PARTNER_HISTORY_KEY, JSON.stringify(next));
    } catch {
      // Private mode / quota: history is a convenience only.
    }
  }
  return next;
}

export function clearPartnerHistory(storage: HistoryStorage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(PARTNER_HISTORY_KEY);
  } catch {
    // ignore
  }
}
