// Query keys for the per-page API hooks. Kept in one file so invalidation
// after a mutation always matches the key a query was registered under.

export const keys = {
  branches: () => ["branches"] as const,
  users: () => ["users"] as const,
  taxGroups: () => ["catalogue", "tax-groups"] as const,
  categories: () => ["catalogue", "categories"] as const,
  products: () => ["catalogue", "products"] as const,
  stockLevels: (branchId: string, lowStockOnly = false) => ["inventory", "levels", branchId, lowStockOnly] as const,
  movements: (branchId: string) => ["inventory", "movements", branchId] as const,
  customers: (q: string) => ["customers", q] as const,
  channels: () => ["ussd-channels"] as const,
  tenant: () => ["tenant"] as const,
  flags: () => ["tenant", "flags"] as const,
  auditLogs: () => ["tenant", "audit-logs"] as const,
  dailySummary: (date: string, branchId?: string | null) => ["sales", "summary", "daily", date, branchId ?? "all"] as const,
  workingSet: (tenantId: string, branchId: string | null) => ["working-set", tenantId, branchId ?? "all"] as const,
};
