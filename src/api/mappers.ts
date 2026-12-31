// Adapters from the backend wire DTOs (src/api/schemas.ts) to the local
// domain shapes the till, receipt and owner screens already speak
// (src/lib/types.ts). Keeping them in one file means a contract change only
// touches this boundary instead of every screen.

import { resolveProductGlyph } from "@/data/product-icons";
import type {
  Branch,
  Category,
  Customer,
  LoyaltyRule,
  Product,
  ReceiptSettings,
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
  StockMovementDto,
  TaxGroupDto,
  TenantDto,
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
