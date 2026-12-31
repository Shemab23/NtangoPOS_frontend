// Wire schemas for the NtangoPOS V1 backend (OpenAPI contract + real service
// shapes). Every request body and every response is validated against one of
// these schemas by the generic apiRequest wrapper, and the inferred types are
// the ones components import.
//
// Shapes mirror the backend tables (numeric columns come back as strings, e.g.
// ratePercent "18.00"), so numeric-ish fields accept string | number here and
// are normalised by the mappers in src/api/mappers.ts when needed.

import { z } from "zod";

// ------------------------------------------------------------------ primitives

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const uuidSchema = z.string().regex(UUID_RE, "Must be a valid UUID");
const stamp = z.string().min(1);
const text = z.string();
const numeric = z.union([z.string(), z.number()]);

// ------------------------------------------------------------------ enums

export const userRoleSchema = z.enum(["owner", "cashier", "manager"]);
export const branchStatusSchema = z.enum(["active", "closed"]);
export const taxModeSchema = z.enum(["inclusive", "exclusive"]);
export const movementTypeSchema = z.enum(["sale", "restock", "adjustment", "refund"]);
export const paymentMethodSchema = z.enum(["cash", "ussd"]);
export const intentStatusSchema = z.enum(["pending", "confirmed", "cancelled"]);
export const loyaltyDiscountTypeSchema = z.enum(["percent", "fixed"]);
export const tenantStatusSchema = z.enum(["active", "suspended", "archived"]);
export const tenantKindSchema = z.enum([
  "grocery",
  "pharmacy",
  "restaurant",
  "boutique",
  "electronics",
  "cosmetics",
  "stationery",
  "hardware",
  "other",
]);
export const TENANT_KINDS = tenantKindSchema.options;
export const contactReportCategorySchema = z.enum(["bug", "client_incident", "setup", "other"]);
export const ussdRecipientTypeSchema = z.enum(["merchant_code", "phone_number"]);

// ------------------------------------------------------------------ entities

export const userSchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema,
  branchId: uuidSchema.nullable().optional(),
  name: text,
  email: z.string().nullable().optional(),
  mustChangePassword: z.boolean().optional(),
  role: userRoleSchema,
  isActive: z.boolean(),
  syncCursor: z.number().optional(),
  createdAt: stamp.optional(),
  updatedAt: stamp.optional(),
});

export const receiptVisibilitySchema = z.object({
  showTin: z.boolean(),
  showPhone: z.boolean(),
  showAddress: z.boolean(),
  showTaxBreakdown: z.boolean(),
});

export const tenantSchema = z.object({
  id: uuidSchema,
  name: text,
  slug: text,
  status: tenantStatusSchema,
  planName: text,
  kind: tenantKindSchema.optional(),
  logoUrl: z.string().nullable().optional(),
  isPartner: z.boolean().optional(),
  acceptsOnlineOrders: z.boolean().optional(),
  maxBranches: z.number(),
  maxUsers: z.number(),
  historyDays: z.number(),
  receiptBranding: z.boolean(),
  loyaltyDiscounts: z.boolean(),
  advancedExports: z.boolean(),
  loyaltyMinScore: z.number(),
  loyaltyMinBasketRwf: z.number(),
  loyaltyDiscountType: loyaltyDiscountTypeSchema,
  loyaltyDiscountValue: z.number(),
  receiptLogoUrl: z.string().nullable().optional(),
  receiptHeader: z.string().nullable().optional(),
  receiptFooter: z.string().nullable().optional(),
  businessPhone: z.string().nullable().optional(),
  businessAddress: z.string().nullable().optional(),
  businessTin: z.string().nullable().optional(),
  receiptVisibility: receiptVisibilitySchema,
  createdAt: stamp.optional(),
  updatedAt: stamp.optional(),
});

export const tenantFlagsSchema = z.object({
  status: tenantStatusSchema,
  planName: text,
  maxBranches: z.number(),
  maxUsers: z.number(),
  historyDays: z.number(),
  receiptBranding: z.boolean(),
  loyaltyDiscounts: z.boolean(),
  advancedExports: z.boolean(),
});

export const branchSchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema,
  name: text,
  location: z.string().nullable().optional(),
  status: branchStatusSchema,
  syncCursor: z.number().optional(),
  createdAt: stamp.optional(),
  updatedAt: stamp.optional(),
});

export const taxGroupSchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema,
  name: text,
  ratePercent: numeric,
  mode: taxModeSchema,
  isDefault: z.boolean(),
  syncCursor: z.number().optional(),
  createdAt: stamp.optional(),
  updatedAt: stamp.optional(),
});

export const categorySchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema,
  name: text,
  syncCursor: z.number().optional(),
  createdAt: stamp.optional(),
  updatedAt: stamp.optional(),
});

export const productSchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema,
  categoryId: uuidSchema.nullable().optional(),
  taxGroupId: uuidSchema.nullable().optional(),
  sku: z.string().nullable().optional(),
  name: text,
  unitLabel: text,
  allowFractional: z.boolean(),
  priceRwf: z.number(),
  costRwf: z.number().nullable().optional(),
  lowStockThreshold: numeric,
  isActive: z.boolean(),
  syncCursor: z.number().optional(),
  createdAt: stamp.optional(),
  updatedAt: stamp.optional(),
});

export const stockLevelSchema = z.object({
  productId: uuidSchema,
  sku: z.string().nullable().optional(),
  name: text,
  unitLabel: text,
  priceRwf: z.number(),
  lowStockThreshold: z.number(),
  currentStock: z.number(),
  isLowStock: z.boolean(),
});

export const stockMovementSchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema,
  branchId: uuidSchema,
  productId: uuidSchema,
  type: movementTypeSchema,
  quantityDelta: numeric,
  reason: text,
  referenceSaleId: uuidSchema.nullable().optional(),
  createdByUserId: uuidSchema,
  syncCursor: z.number().optional(),
  createdAt: stamp,
});

export const customerSchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema,
  name: text,
  normalizedName: text.optional(),
  loyaltyScore: z.number(),
  syncCursor: z.number().optional(),
  createdAt: stamp.optional(),
  updatedAt: stamp.optional(),
});

export const ussdChannelSchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema,
  label: text,
  recipientType: ussdRecipientTypeSchema,
  recipientValue: text,
  accountName: text,
  ussdTemplate: text,
  isActive: z.boolean(),
  syncCursor: z.number().optional(),
  createdAt: stamp.optional(),
  updatedAt: stamp.optional(),
});

export const ussdPreviewSchema = z.object({
  channelId: uuidSchema,
  label: text,
  accountName: text,
  rawUssdString: text,
  qrPayload: text,
});

export const paymentIntentSchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema,
  branchId: uuidSchema,
  saleId: uuidSchema.nullable().optional(),
  ussdChannelId: uuidSchema.nullable().optional(),
  channelLabelSnapshot: text,
  recipientAccountNameSnapshot: text,
  rawUssdString: text,
  amountRwf: z.number(),
  status: intentStatusSchema,
  payerName: z.string().nullable().optional(),
  confirmedByUserId: uuidSchema.nullable().optional(),
  cancelledReason: z.string().nullable().optional(),
  deviceCreatedAt: stamp,
  resolvedAt: stamp.nullable().optional(),
  syncCursor: z.number().optional(),
});

export const serverSaleSchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema,
  branchId: uuidSchema,
  cashierId: uuidSchema,
  customerId: uuidSchema.nullable().optional(),
  receiptNumber: text,
  subtotalRwf: z.number(),
  discountRwf: z.number(),
  taxTotalRwf: z.number(),
  totalRwf: z.number(),
  paymentMethod: paymentMethodSchema,
  cashReceivedRwf: z.number().nullable().optional(),
  changeGivenRwf: z.number().nullable().optional(),
  loyaltyAwarded: z.boolean().optional(),
  deviceCreatedAt: stamp,
  syncedAt: stamp.optional(),
  syncCursor: z.number().optional(),
});

export const auditLogSchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema,
  actorUserId: uuidSchema.nullable().optional(),
  action: text,
  entityType: text,
  entityId: uuidSchema.nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  createdAt: stamp,
});

export const dailySummarySchema = z.object({
  date: text,
  branchId: z.union([uuidSchema, z.literal("all")]),
  byPaymentType: z.array(
    z.object({
      paymentMethod: paymentMethodSchema,
      saleCount: z.number(),
      totalRwf: z.number(),
      taxTotalRwf: z.number(),
    }),
  ),
  byCashier: z.array(
    z.object({
      cashierId: uuidSchema,
      cashierName: z.string().nullable().optional(),
      saleCount: z.number(),
      totalRwf: z.number(),
    }),
  ),
});

export const authClaimsSchema = z.object({
  tenantId: uuidSchema,
  userId: uuidSchema,
  role: z.enum(["owner", "cashier", "manager"]),
  branchId: uuidSchema.nullable(),
  mustChangePassword: z.boolean().optional(),
  exp: z.number(),
});

// ------------------------------------------------------------------ response wrappers

const listOf = <T extends z.ZodTypeAny>(key: string, item: T) => z.object({ [key]: z.array(item) });

export const branchesResponseSchema = listOf("branches", branchSchema);
export const branchResponseSchema = z.object({ branch: branchSchema });
export const usersResponseSchema = listOf("users", userSchema);
export const userResponseSchema = z.object({ user: userSchema });
export const tenantResponseSchema = z.object({ tenant: tenantSchema });
export const flagsResponseSchema = z.object({ flags: tenantFlagsSchema });
export const taxGroupsResponseSchema = listOf("taxGroups", taxGroupSchema);
export const taxGroupResponseSchema = z.object({ taxGroup: taxGroupSchema });
export const categoriesResponseSchema = listOf("categories", categorySchema);
export const categoryResponseSchema = z.object({ category: categorySchema });
export const productsResponseSchema = listOf("products", productSchema);
export const productResponseSchema = z.object({ product: productSchema });
export const bulkAssignResponseSchema = z.object({ updatedProducts: z.number() });
export const stockLevelsResponseSchema = z.object({
  branchId: uuidSchema,
  levels: z.array(stockLevelSchema),
});
export const movementsResponseSchema = listOf("movements", stockMovementSchema);
export const movementResponseSchema = z.object({ movement: stockMovementSchema });
export const customersResponseSchema = listOf("customers", customerSchema);
export const customerResponseSchema = z.object({ customer: customerSchema });
export const channelsResponseSchema = listOf("channels", ussdChannelSchema);
export const channelResponseSchema = z.object({ channel: ussdChannelSchema });
export const previewResponseSchema = z.object({ preview: ussdPreviewSchema });
export const intentResponseSchema = z.object({
  intent: paymentIntentSchema,
  qrPayload: z.string().optional(),
});
export const singleIntentResponseSchema = z.object({ intent: paymentIntentSchema });
export const saleResponseSchema = z.object({ sale: serverSaleSchema, deduplicated: z.boolean() });
export const outboxResponseSchema = z.object({
  processed: z.number(),
  results: z.array(
    z.object({
      id: uuidSchema,
      status: z.string(),
      deduplicated: z.boolean(),
    }),
  ),
});
export const auditLogsResponseSchema = listOf("logs", auditLogSchema);
export const meResponseSchema = z.object({ auth: authClaimsSchema });
export const pullResponseSchema = z.object({
  nextCursor: z.number(),
  changes: z.object({
    branches: z.array(branchSchema),
    users: z.array(
      z.object({
        id: uuidSchema,
        branchId: uuidSchema.nullable().optional(),
        name: text,
        role: userRoleSchema,
        isActive: z.boolean(),
        syncCursor: z.number().optional(),
      }),
    ),
    taxGroups: z.array(taxGroupSchema),
    categories: z.array(categorySchema),
    products: z.array(productSchema),
    customers: z.array(customerSchema),
    ussdChannels: z.array(ussdChannelSchema),
  }),
  branchStockLevels: z.array(stockLevelSchema),
});
export const dailySummaryResponseSchema = z.object({ summary: dailySummarySchema });

// ------------------------------------------------------------------ auth request / response

export const publicTenantSummarySchema = z.object({
  id: uuidSchema,
  name: text,
  slug: text,
  kind: tenantKindSchema,
  logoUrl: z.string().nullable().optional(),
});
export const publicTenantSchema = publicTenantSummarySchema.extend({
  businessAddress: z.string().nullable().optional(),
  branches: z.array(
    z.object({
      id: uuidSchema,
      name: text,
      location: z.string().nullable().optional(),
    }),
  ),
});
export const publicTenantsResponseSchema = z.object({ tenants: z.array(publicTenantSchema) });

export const ownerLoginBodySchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
  tenantSlug: z.string().trim().toLowerCase().min(2).max(80).optional(),
});
export const ownerLoginResponseSchema = z.object({
  token: z.string().min(1),
  mustChangePassword: z.boolean(),
  user: userSchema,
  tenant: publicTenantSummarySchema,
});

export const changePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(10, "Use at least 10 characters")
      .max(128)
      .regex(/[A-Z]/, "Add at least one uppercase letter")
      .regex(/[a-z]/, "Add at least one lowercase letter")
      .regex(/[0-9]/, "Add at least one number"),
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: "New password must differ from the current password",
    path: ["newPassword"],
  });
export const changePasswordResponseSchema = z.object({
  token: z.string().min(1),
  user: userSchema,
});

export const cashierLoginBodySchema = z.object({
  tenantSlug: z.string().trim().min(2, "Shop code is required").transform((v) => v.toLowerCase()),
  branchId: uuidSchema,
  userId: uuidSchema,
  pin: z.string().regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits"),
});
export const cashierLoginResponseSchema = z.object({
  token: z.string().min(1),
  user: userSchema,
  branch: branchSchema,
  tenant: publicTenantSummarySchema,
});

export const staffPinLoginBodySchema = z.object({
  tenantSlug: z.string().trim().min(2, "Choose your business first").transform((v) => v.toLowerCase()),
  pin: z.string().regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits"),
});
export const staffPinLoginResponseSchema = cashierLoginResponseSchema;

// ------------------------------------------------------------------ body schemas (mutations)

export const createBranchBodySchema = z.object({
  name: z.string().trim().min(2, "Branch name is required").max(120),
  location: z.string().trim().max(200).nullable().optional(),
});
export const updateBranchBodySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  location: z.string().trim().max(200).nullable().optional(),
});
export const closeBranchBodySchema = z.object({ confirmClose: z.literal(true) });

export const createCashierBodySchema = z.object({
  branchId: uuidSchema,
  name: z.string().trim().min(2, "Cashier name is required").max(120),
  pin: z.string().regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits"),
});
export const resetPinBodySchema = z.object({
  newPin: z.string().regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits"),
});

export const createTaxGroupBodySchema = z.object({
  name: z.string().trim().min(1, "Tax group name is required").max(80),
  ratePercent: z.number().min(0).max(100),
  mode: taxModeSchema.optional(),
  isDefault: z.boolean().optional(),
});
export const bulkAssignTaxBodySchema = z.object({
  taxGroupId: uuidSchema.nullable(),
  productIds: z.array(uuidSchema).optional(),
  categoryIds: z.array(uuidSchema).optional(),
});
export const createCategoryBodySchema = z.object({
  name: z.string().trim().min(1, "Category name is required").max(100),
});
export const productBodySchema = z.object({
  categoryId: uuidSchema.nullable().optional(),
  taxGroupId: uuidSchema.nullable().optional(),
  sku: z.string().trim().max(64).nullable().optional(),
  name: z.string().trim().min(1, "Product name is required").max(160),
  unitLabel: z.string().trim().min(1).max(30).optional(),
  allowFractional: z.boolean().optional(),
  priceRwf: z.number().int("Price must be a whole number of RWF").min(0),
  costRwf: z.number().int().min(0).nullable().optional(),
  lowStockThreshold: z.number().min(0).optional(),
  isActive: z.boolean().optional(),
});
export const updateProductBodySchema = productBodySchema.partial();

export const restockBodySchema = z.object({
  branchId: uuidSchema,
  productId: uuidSchema,
  quantity: z.number().positive("Quantity must be above zero"),
  reason: z.string().trim().min(3, "A short reason is required").max(300),
});
export const adjustBodySchema = z.object({
  branchId: uuidSchema,
  productId: uuidSchema,
  quantityDelta: z.number().refine((n) => n !== 0, "Quantity change cannot be zero"),
  reason: z.string().trim().min(3, "A short reason is required").max(300),
});

export const upsertCustomerBodySchema = z.object({
  name: z.string().trim().min(2, "Customer name must be at least 2 characters").max(140),
});

export const channelBodySchema = z.object({
  label: z.string().trim().min(2, "Channel label is required").max(80),
  recipientType: ussdRecipientTypeSchema,
  recipientValue: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .regex(/^[0-9+]+$/, "Use digits only (and + for phone numbers)"),
  accountName: z.string().trim().min(2, "Account name is required").max(120),
  ussdTemplate: z.string().trim().min(5).max(160),
  isActive: z.boolean().optional(),
});
export const updateChannelBodySchema = channelBodySchema.partial();
export const previewBodySchema = z.object({ amountRwf: z.number().int().positive() });

export const createIntentBodySchema = z.object({
  id: uuidSchema,
  branchId: uuidSchema,
  ussdChannelId: uuidSchema,
  amountRwf: z.number().int().positive(),
  deviceCreatedAt: stamp,
});
export const confirmIntentBodySchema = z.object({
  payerName: z.string().trim().min(2, "Payer's full name is required").max(140),
  saleId: uuidSchema.optional(),
});
export const cancelIntentBodySchema = z.object({
  reason: z.string().trim().min(3, "Cancellation reason is required").max(300),
});

export const saleItemSnapshotBodySchema = z.object({
  productId: uuidSchema.nullable().optional(),
  productName: z.string().trim().min(1).max(160),
  unitLabel: z.string().trim().min(1).max(30),
  unitPriceRwf: z.number().int().min(0),
  quantity: z.number().positive(),
  taxName: z.string().trim().min(1).max(80),
  taxRatePercent: z.number().min(0),
  taxMode: taxModeSchema,
  taxAmountRwf: z.number().int().min(0),
  roundedLineTotalRwf: z.number().int().min(0).refine((v) => v % 100 === 0, "Line totals round to 100 RWF"),
});
export const uploadSaleBodySchema = z.object({
  id: uuidSchema,
  branchId: uuidSchema,
  cashierId: uuidSchema,
  receiptNumber: z.string().trim().min(1).max(60),
  payerName: z.string().trim().min(2).max(140).nullable().optional(),
  subtotalRwf: z.number().int().min(0),
  discountRwf: z.number().int().min(0),
  taxTotalRwf: z.number().int().min(0),
  totalRwf: z.number().int().min(0),
  paymentMethod: paymentMethodSchema,
  cashReceivedRwf: z.number().int().min(0).nullable().optional(),
  changeGivenRwf: z.number().int().min(0).nullable().optional(),
  paymentIntentId: uuidSchema.nullable().optional(),
  deviceCreatedAt: stamp,
  items: z.array(saleItemSnapshotBodySchema).min(1),
});
export const syncOutboxBodySchema = z.object({ sales: z.array(uploadSaleBodySchema).max(200) });

export const updateTenantSettingsBodySchema = z.object({
  name: z.string().trim().min(2, "Business name is required").max(120).optional(),
  kind: tenantKindSchema.optional(),
  logoUrl: z
    .string()
    .trim()
    .url("Logo URL must be a full https:// address")
    .max(500)
    .refine((value) => /^https?:\/\//i.test(value), "Logo URL must start with https://")
    .nullable()
    .optional(),
  loyaltyMinScore: z.number().int().min(1).optional(),
  loyaltyMinBasketRwf: z.number().int().min(0).optional(),
  loyaltyDiscountType: loyaltyDiscountTypeSchema.optional(),
  loyaltyDiscountValue: z.number().int().min(1).optional(),
  receiptLogoUrl: z.string().nullable().optional(),
  receiptHeader: z.string().max(500).nullable().optional(),
  receiptFooter: z.string().max(500).nullable().optional(),
  businessPhone: z.string().max(40).nullable().optional(),
  businessAddress: z.string().max(300).nullable().optional(),
  businessTin: z.string().max(40).nullable().optional(),
  receiptVisibility: receiptVisibilitySchema.partial().optional(),
  isPartner: z.boolean().optional(),
  acceptsOnlineOrders: z.boolean().optional(),
});

// ------------------------------------------------------------------ public partner directory
// GET /api/public/partners and /api/public/partners/:slug (no auth). These are
// what the home page and the /partners pages read.

export const publicPartnerBranchSchema = z.object({
  id: uuidSchema,
  name: text,
  location: z.string().nullable(),
  status: branchStatusSchema,
});

export const publicPartnerSummarySchema = z.object({
  id: uuidSchema,
  name: text,
  slug: text,
  kind: z.string(),
  logoUrl: z.string().nullable(),
  location: z.string().nullable(),
  phone: z.string().nullable(),
  acceptsOnlineOrders: z.boolean(),
  branches: z.array(publicPartnerBranchSchema),
  productCount: z.number(),
  inStockProductCount: z.number(),
  categories: z.array(text),
  matchingProducts: z.array(text),
});

export const publicPartnerProductSchema = z.object({
  id: uuidSchema,
  name: text,
  sku: z.string().nullable(),
  categoryId: uuidSchema.nullable(),
  categoryName: z.string().nullable(),
  unitLabel: text,
  allowFractional: z.boolean(),
  priceRwf: z.number(),
  stockByBranch: z.record(
    z.string(),
    z.object({ currentStock: z.number(), inStock: z.boolean() }),
  ),
});

export const publicPartnerDetailSchema = publicPartnerSummarySchema.extend({
  categoriesList: z.array(z.object({ id: uuidSchema, name: text })),
  products: z.array(publicPartnerProductSchema),
});

export const partnersResponseSchema = z.object({ partners: z.array(publicPartnerSummarySchema) });
export const partnerResponseSchema = z.object({ partner: publicPartnerDetailSchema });
export const partnerListSchema = z.array(publicPartnerSummarySchema);

// ------------------------------------------------------------------ public contact / delete wrappers

export const createContactReportBodySchema = z.object({
  category: contactReportCategorySchema.default("other"),
  name: z.string().trim().max(120).optional(),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .refine((value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Enter a valid email address"),
  phone: z.string().trim().max(40).optional(),
  shopName: z.string().trim().max(120).optional(),
  tenantSlug: z.string().trim().max(80).optional(),
  pagePath: z.string().trim().max(200).optional(),
  message: z
    .string()
    .trim()
    .min(5, "Tell us what happened in a few words")
    .max(4000, "Keep the report under 4000 characters"),
});
export const contactReportSchema = z.object({
  id: uuidSchema,
  tenantId: uuidSchema.nullable().optional(),
  category: contactReportCategorySchema,
  name: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  shopName: z.string().nullable().optional(),
  tenantSlug: z.string().nullable().optional(),
  pagePath: z.string().nullable().optional(),
  message: text,
  createdAt: stamp.optional(),
});
export const createContactReportResponseSchema = z.object({ report: contactReportSchema });

export const deleteResponseSchema = z.object({
  deleted: z.boolean(),
  id: uuidSchema,
});

// ------------------------------------------------------------------ list schemas (hook payloads)

export const branchListSchema = z.array(branchSchema);
export const userListSchema = z.array(userSchema);
export const taxGroupListSchema = z.array(taxGroupSchema);
export const categoryListSchema = z.array(categorySchema);
export const productListSchema = z.array(productSchema);
export const stockLevelListSchema = z.array(stockLevelSchema);
export const stockMovementListSchema = z.array(stockMovementSchema);
export const customerListSchema = z.array(customerSchema);
export const channelListSchema = z.array(ussdChannelSchema);
export const auditLogListSchema = z.array(auditLogSchema);

// ------------------------------------------------------------------ inferred types

export type UserDto = z.infer<typeof userSchema>;
export type TenantDto = z.infer<typeof tenantSchema>;
export type TenantFlagsDto = z.infer<typeof tenantFlagsSchema>;
export type BranchDto = z.infer<typeof branchSchema>;
export type TaxGroupDto = z.infer<typeof taxGroupSchema>;
export type CategoryDto = z.infer<typeof categorySchema>;
export type ProductDto = z.infer<typeof productSchema>;
export type StockLevelDto = z.infer<typeof stockLevelSchema>;
export type StockMovementDto = z.infer<typeof stockMovementSchema>;
export type CustomerDto = z.infer<typeof customerSchema>;
export type UssdChannelDto = z.infer<typeof ussdChannelSchema>;
export type UssdPreviewDto = z.infer<typeof ussdPreviewSchema>;
export type PaymentIntentDto = z.infer<typeof paymentIntentSchema>;
export type ServerSaleDto = z.infer<typeof serverSaleSchema>;
export type AuditLogDto = z.infer<typeof auditLogSchema>;
export type DailySummaryDto = z.infer<typeof dailySummarySchema>;
export type OwnerLoginBody = z.infer<typeof ownerLoginBodySchema>;
export type OwnerLoginResponse = z.infer<typeof ownerLoginResponseSchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;
export type ChangePasswordResponse = z.infer<typeof changePasswordResponseSchema>;
export type CashierLoginBody = z.infer<typeof cashierLoginBodySchema>;
export type CashierLoginResponse = z.infer<typeof cashierLoginResponseSchema>;
export type CreateBranchBody = z.infer<typeof createBranchBodySchema>;
export type UpdateBranchBody = z.infer<typeof updateBranchBodySchema>;
export type CreateCashierBody = z.infer<typeof createCashierBodySchema>;
export type ResetPinBody = z.infer<typeof resetPinBodySchema>;
export type CreateTaxGroupBody = z.infer<typeof createTaxGroupBodySchema>;
export type BulkAssignTaxBody = z.infer<typeof bulkAssignTaxBodySchema>;
export type CreateCategoryBody = z.infer<typeof createCategoryBodySchema>;
export type ProductBody = z.infer<typeof productBodySchema>;
export type UpdateProductBody = z.infer<typeof updateProductBodySchema>;
export type RestockBody = z.infer<typeof restockBodySchema>;
export type AdjustBody = z.infer<typeof adjustBodySchema>;
export type ChannelBody = z.infer<typeof channelBodySchema>;
export type UpdateChannelBody = z.infer<typeof updateChannelBodySchema>;
export type CreateIntentBody = z.infer<typeof createIntentBodySchema>;
export type ConfirmIntentBody = z.infer<typeof confirmIntentBodySchema>;
export type CancelIntentBody = z.infer<typeof cancelIntentBodySchema>;
export type UploadSaleBody = z.infer<typeof uploadSaleBodySchema>;
export type UpdateTenantSettingsBody = z.infer<typeof updateTenantSettingsBodySchema>;
export type CreateIntentResponse = z.infer<typeof intentResponseSchema>;
export type OutboxResponse = z.infer<typeof outboxResponseSchema>;
export type PullResponse = z.infer<typeof pullResponseSchema>;
export type PublicPartnerBranch = z.infer<typeof publicPartnerBranchSchema>;
export type PublicPartnerSummary = z.infer<typeof publicPartnerSummarySchema>;
export type PublicPartnerProduct = z.infer<typeof publicPartnerProductSchema>;
export type PublicPartnerDetail = z.infer<typeof publicPartnerDetailSchema>;
export type TenantKind = z.infer<typeof tenantKindSchema>;
export type PublicTenantSummary = z.infer<typeof publicTenantSummarySchema>;
export type PublicTenant = z.infer<typeof publicTenantSchema>;
export type StaffPinLoginBody = z.infer<typeof staffPinLoginBodySchema>;
export type StaffPinLoginResponse = z.infer<typeof staffPinLoginResponseSchema>;
export type ContactReportCategory = z.infer<typeof contactReportCategorySchema>;
export type CreateContactReportBody = z.infer<typeof createContactReportBodySchema>;
export type CreateContactReportResponse = z.infer<typeof createContactReportResponseSchema>;
export type DeleteResponse = z.infer<typeof deleteResponseSchema>;
