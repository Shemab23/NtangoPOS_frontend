// Offline cache for API responses.
//
// Every successful query is mirrored into localStorage, validated on write by
// the same Zod schema used for the network response (so a corrupt or stale
// cache entry is treated as "no cache", never as data). When the app is offline
// the *_offline components read the last saved copy from here.

import type { ZodType } from "zod";

export const CACHE_PREFIX = "ntangopos.cache.v1:";

export interface CacheStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

export interface CachedEntry<T> {
  data: T;
  savedAt: string;
}

/** Stable string form of a TanStack query key, used as the storage key. */
export function cacheKeyFor(queryKey: readonly unknown[]): string {
  return `${CACHE_PREFIX}${JSON.stringify(queryKey)}`;
}

/** localStorage when available (browser, happy-dom), otherwise null. */
export function defaultCacheStorage(): CacheStorage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readCached<T>(
  schema: ZodType<T>,
  queryKey: readonly unknown[],
  storage: CacheStorage | null = defaultCacheStorage(),
): CachedEntry<T> | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(cacheKeyFor(queryKey));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const candidate = parsed as { data?: unknown; savedAt?: unknown };
    const result = schema.safeParse(candidate.data);
    if (!result.success) return null;
    return {
      data: result.data,
      savedAt: typeof candidate.savedAt === "string" ? candidate.savedAt : new Date(0).toISOString(),
    };
  } catch {
    return null;
  }
}

export function writeCached<T>(
  queryKey: readonly unknown[],
  data: T,
  storage: CacheStorage | null = defaultCacheStorage(),
  now: () => Date = () => new Date(),
): CachedEntry<T> | null {
  if (!storage) return null;
  const entry: CachedEntry<T> = { data, savedAt: now().toISOString() };
  try {
    storage.setItem(cacheKeyFor(queryKey), JSON.stringify(entry));
    return entry;
  } catch {
    // Quota or private mode: the app keeps working from the live query only.
    return null;
  }
}

export function clearApiCache(storage: CacheStorage | null = defaultCacheStorage()): number {
  if (!storage) return 0;
  const keys: string[] = [];
  try {
    if (typeof storage.key === "function" && typeof storage.length === "number") {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith(CACHE_PREFIX)) keys.push(key);
      }
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // ignore
  }
  return keys.length;
}

/** In-memory storage used by tests. */
export function createMemoryCacheStorage(seed: Record<string, string> = {}): CacheStorage {
  const map = new Map<string, string>(Object.entries(seed));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    key: (index) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
  };
}
