// Adapters from the backend wire DTOs (src/api/schemas.ts) to the local
// domain shapes the till, receipt and owner screens already speak
// (src/lib/types.ts). Keeping them in one file means a contract change only
// touches this boundary instead of every screen.

import { resolveProductGlyph } from "@/data/product-icons";
import { QTY_SCALE, taxForAmount } from "@/lib/money";
import type {
  Branch,
  Category,
  Customer,
  LoyaltyRule,
  Product,
  ReceiptSettings,
  Sale,
  Staff,
  StockMovement,
  TaxGroup,
  Tenant,
  Unit,
  UssdChannel,
} from "@/lib/types";
import { UNITS } from "@/lib/types";
import type {
  BranchDto,
  CategoryDto,
  CustomerDto,
  ProductDto,
  PullResponse,
  StockMovementDto,
  TaxGroupDto,
  TenantDto,
  UploadSaleBody,
  UserDto,
  UssdChannelDto,
} from "./schemas";

/** Backend `unitLabel` is free text; the local UI knows a fixed unit list. */
export function toUnit(unitLabel: string | null | undefined): Unit {
  const label = (unitLabel ?? "").trim().toLowerCase();
  const match = UNITS.find((unit) => unit.toLowerCase() === label);
  return match ?? "pc";
}

function roundTo(value: string | number | null | undefined, fallback = 0): number {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

export function toCategory(dto: CategoryDto): Category {
  return { id: dto.id, name: dto.name };
}

export function toTaxGroup(dto: TaxGroupDto): TaxGroup {
  return {
    id: dto.id,
    name: dto.name,
    rate: roundTo(dto.ratePercent),
    mode: dto.mode,
  };
}

export function toProduct(
  dto: ProductDto,
  context: { categories?: CategoryDto[]; taxGroups?: TaxGroupDto[] } = {},
): Product {
  const fallbackTaxGroup = context.taxGroups?.find((group) => group.isDefault) ?? context.taxGroups?.[0];
  return {
    id: dto.id,
    name: dto.name,
    categoryId: dto.categoryId ?? "",
    unit: toUnit(dto.unitLabel),
    price: dto.priceRwf,
    cost: dto.costRwf ?? 0,
    lowStock: roundTo(dto.lowStockThreshold),
    taxGroupId: dto.taxGroupId ?? fallbackTaxGroup?.id ?? "",
    glyph: resolveProductGlyph(null, dto.name),
    active: dto.isActive,
  };
}

/** Short branch badge (2-3 letters) derived from the branch name. */
export function branchCodeFromName(name: string): string {
  const words = name
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);
  if (words.length === 0) return "BR";
  if (words.length === 1) return words[0]!.slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

export function toBranch(dto: BranchDto): Branch {
  return {
    id: dto.id,
    name: dto.name,
    code: branchCodeFromName(dto.name),
    address: dto.location ?? "",
    open: dto.status === "active",
  };
}

export function toStaff(dto: UserDto): Staff {
  return {
    id: dto.id,
    name: dto.name,
    role: dto.role === "cashier" ? "cashier" : "owner",
    branchId: dto.branchId ?? null,
    pin: null,
    active: dto.isActive,
  };
}

export function toCustomer(dto: CustomerDto): Customer {
  return { id: dto.id, name: dto.name, marks: dto.loyaltyScore };
}

export function toUssdChannel(dto: UssdChannelDto): UssdChannel {
  return {
    id: dto.id,
    label: dto.label,
    recipientType: dto.recipientType === "phone_number" ? "phone" : "merchant_code",
    recipient: dto.recipientValue,
    template: dto.ussdTemplate,
    accountName: dto.accountName,
    active: dto.isActive,
    note: "",
  };
}

export function toStockMovement(dto: StockMovementDto): StockMovement {
  const kind = dto.type === "restock" ? "receive" : dto.type === "sale" ? "sale" : "adjust";
  return {
    id: dto.id,
    branchId: dto.branchId,
    productId: dto.productId,
    qtyMilli: Math.round(roundTo(dto.quantityDelta) * 1000),
    kind,
    reason: dto.reason,
    byStaffId: dto.createdByUserId,
    at: dto.createdAt,
    ...(dto.referenceSaleId ? { saleId: dto.referenceSaleId } : {}),
  };
}

export function toTenant(dto: TenantDto): Tenant {
  return {
    name: dto.name,
    plan: dto.planName,
    status: dto.status,
    flags: {
      maxBranches: dto.maxBranches,
      maxUsers: dto.maxUsers,
      historyDays: dto.historyDays,
      receiptBranding: dto.receiptBranding,
      loyaltyDiscounts: dto.loyaltyDiscounts,
      advancedExports: dto.advancedExports,
    },
  };
}

export function toLoyaltyRule(dto: TenantDto): LoyaltyRule {
  return {
    enabled: dto.loyaltyDiscounts,
    minMarks: dto.loyaltyMinScore,
    minBasket: dto.loyaltyMinBasketRwf,
    type: dto.loyaltyDiscountType,
    value: dto.loyaltyDiscountValue,
  };
}

export function toReceiptSettings(dto: TenantDto): ReceiptSettings {
  const header = dto.receiptHeader?.trim() ?? "";
  const firstLine = header.split(/\r?\n/)[0] ?? "";
  return {
    shopName: dto.name,
    headerLine: firstLine,
    footerLine: dto.receiptFooter ?? "",
    phone: dto.businessPhone ?? "",
    address: dto.businessAddress ?? "",
    tin: dto.businessTin ?? "",
    showTin: dto.receiptVisibility.showTin,
    showTax: dto.receiptVisibility.showTaxBreakdown,
    showCashier: true,
    logoDataUrl: dto.receiptLogoUrl ?? null,
  };
}

/** Key used in the offline cache for a branch's stock levels. */
export function branchLabel(branch: Pick<BranchDto, "name" | "location">): string {
  return branch.location ? `${branch.name} · ${branch.location}` : branch.name;
}

// ---------------------------------------------------------------------------
// Sync: local sale -> outbox wire body, and pull delta -> local collections.
// ---------------------------------------------------------------------------

const UUID_EXACT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_ANY_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * The local store prefixes device ids (`sale-<uuid>`, `pay-<uuid>`). The
 * backend columns are bare UUIDs, so recover the stable UUID suffix. A bare
 * UUID is returned lower-cased; null when the id carries no UUID.
 */
export function extractUuid(value: string | null | undefined): string | null {
  if (!value) return null;
  if (UUID_EXACT_RE.test(value)) return value.toLowerCase();
  const match = value.match(UUID_ANY_RE);
  return match ? match[0].toLowerCase() : null;
}

function requireUuid(value: string | null | undefined, label: string): string {
  const uuid = extractUuid(value);
  if (!uuid) throw new Error(`${label} must be a UUID before it can sync (got "${String(value)}")`);
  return uuid;
}

/**
 * Convert a saved local sale into the idempotent upload body accepted by both
 * POST /api/sales and POST /api/sales/sync/outbox. The sale's own id (a device
 * UUID) is the idempotency key, so retries and replays never duplicate it.
 *
 * `paymentIntentId` is supplied by the sync engine after the matching USSD
 * intent has been created + human-confirmed on the server (the backend refuses
 * a USSD sale without a confirmed intent).
 */
export function saleToUploadBody(
  sale: Sale,
  options: { paymentIntentId?: string | null } = {},
): UploadSaleBody {
  const isUssd = sale.payment.method === "ussd";
  const paymentIntentId = isUssd
    ? requireUuid(options.paymentIntentId, "USSD payment intent id")
    : null;

  const items = sale.lines.map((line) => {
    // Quantities leave the device as decimal units (the backend stores 3 dp);
    // the local ledger keeps integer milli-units.
    const quantity = Number((line.qtyMilli / QTY_SCALE).toFixed(3));
    const taxAmountRwf = taxForAmount(line.lineTotal, line.taxRate, line.taxMode).tax;
    return {
      productId: extractUuid(line.productId),
      productName: line.name,
      unitLabel: line.unit,
      unitPriceRwf: line.unitPrice,
      quantity,
      taxName: line.taxName,
      taxRatePercent: line.taxRate,
      taxMode: line.taxMode,
      taxAmountRwf,
      roundedLineTotalRwf: line.lineTotal,
    };
  });

  // Total tax across inclusive + exclusive rows (the header tax column is
  // informational; the backend validates line rounding and the cash/intent
  // rules, not the header arithmetic).
  const taxTotalRwf = sale.taxBreakdown.reduce((sum, row) => sum + row.tax, 0);
  const payerName =
    sale.customerName && sale.customerName.trim().length >= 2 ? sale.customerName.trim() : null;
  const payment = sale.payment;

  const body: UploadSaleBody = {
    id: requireUuid(sale.id, "Sale id"),
    branchId: requireUuid(sale.branchId, "Sale branch id"),
    cashierId: requireUuid(sale.cashierId, "Sale cashier id"),
    receiptNumber: sale.receiptNo,
    ...(payerName ? { payerName } : {}),
    subtotalRwf: sale.subtotal,
    discountRwf: sale.discount,
    taxTotalRwf,
    totalRwf: sale.total,
    paymentMethod: payment.method,
    ...(payment.method === "cash"
      ? {
          cashReceivedRwf: payment.received,
          changeGivenRwf: payment.change,
        }
      : {}),
    ...(paymentIntentId ? { paymentIntentId } : {}),
    deviceCreatedAt: sale.createdAt,
    items,
  };
  return body;
}

/** Domain collections produced from one delta pull. */
export interface PullCollections {
  branches: Branch[];
  staff: Staff[];
  taxGroups: TaxGroup[];
  categories: Category[];
  products: Product[];
  channels: UssdChannel[];
  customers: Customer[];
  /** productId -> last-known stock in milli-units for the pulled branch. */
  stockMilli: Record<string, number>;
}

/** Map a validated GET /api/sales/sync/pull payload into local domain shapes. */
export function pullToCollections(pull: PullResponse): PullCollections {
  return {
    branches: pull.changes.branches.map(toBranch),
    staff: pull.changes.users.map((user) => ({
      id: user.id,
      name: user.name,
      role: user.role === "cashier" ? ("cashier" as const) : ("owner" as const),
      branchId: user.branchId ?? null,
      pin: null,
      active: user.isActive,
    })),
    taxGroups: pull.changes.taxGroups.map(toTaxGroup),
    categories: pull.changes.categories.map(toCategory),
    products: pull.changes.products.map((product) =>
      toProduct(product, {
        categories: pull.changes.categories,
        taxGroups: pull.changes.taxGroups,
      }),
    ),
    channels: pull.changes.ussdChannels.map(toUssdChannel),
    customers: pull.changes.customers.map(toCustomer),
    // Backend stock is in decimal base units (e.g. 22 kg, 0.7 kg); the till
    // works in integer milli-units.
    stockMilli: Object.fromEntries(
      pull.branchStockLevels.map((level) => [level.productId, Math.round(level.currentStock * QTY_SCALE)]),
    ),
  };
}

/**
 * Upsert incoming rows into the current collection by id. Re-exported from
 * the shared lib helper so callers can import mapping + merging from one
 * boundary. Used for delta pulls after the first full snapshot replaces seed.
 */
export { mergeById } from "@/lib/merge";
