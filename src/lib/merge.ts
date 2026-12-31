// Collection merge helper used when applying delta pulls to the local
// working set. Kept in lib (not the API layer) so the state store can use it
// without importing wire mappers.

/**
 * Upsert `incoming` rows into `current` by id. Existing rows keep their
 * position and are replaced in place; brand-new rows are appended. An empty
 * delta returns the original array reference.
 */
export function mergeById<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  if (incoming.length === 0) return current;
  const byId = new Map<string, T>(current.map((item) => [item.id, item]));
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()];
}
