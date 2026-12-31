// Shared fixtures for the frontend test suite (valid UUIDs + wire shapes).

import type {
  DailySummaryDto,
  PublicPartnerDetail,
  PublicPartnerSummary,
  StockLevelDto,
  UserDto,
} from "@/api/schemas";

export const IDS = {
  shop: "99999999-9999-4999-8999-999999999999",
  shop2: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  branchDowntown: "11111111-1111-4111-8111-111111111111",
  branchRemera: "22222222-2222-4222-8222-222222222222",
  branchMilk: "12121212-1212-4212-8212-121212121212",
  productRice: "33333333-3333-4333-8333-333333333333",
  productOil: "44444444-4444-4444-8444-444444444444",
  productSoap: "55555555-5555-4555-8555-555555555555",
  productMilk: "56565656-5656-4656-8656-565656565656",
  catGrains: "66666666-6666-4666-8666-666666666666",
  catCooking: "77777777-7777-4777-8777-777777777777",
  catCleaning: "88888888-8888-4888-8888-888888888888",
  catDairy: "89898989-8989-4989-8989-898989898989",
  tenant: "10101010-1010-4010-8010-101010101010",
  cashier: "20202020-2020-4020-8020-202020202020",
} as const;

export const partnerSummary: PublicPartnerSummary = {
  id: IDS.shop,
  name: "ANME Trading Group (Demo)",
  slug: "anme-trading-demo",
  location: "KN 3 Rd, Kigali",
  phone: "+250 788 123 456",
  acceptsOnlineOrders: true,
  branches: [
    { id: IDS.branchDowntown, name: "Downtown HQ", location: "KN 3 Rd", status: "active" },
    { id: IDS.branchRemera, name: "Remera Branch", location: "Remera, Kigali", status: "active" },
  ],
  productCount: 3,
  categories: ["Grains & flour", "Cooking oil", "Cleaning"],
  matchingProducts: ["Rice 25 kg bag"],
};

export const partnerDetail: PublicPartnerDetail = {
  ...partnerSummary,
  categoriesList: [
    { id: IDS.catGrains, name: "Grains & flour" },
    { id: IDS.catCooking, name: "Cooking oil" },
    { id: IDS.catCleaning, name: "Cleaning" },
  ],
  products: [
    {
      id: IDS.productRice,
      name: "Rice 25 kg bag",
      sku: "RICE-25",
      categoryId: IDS.catGrains,
      categoryName: "Grains & flour",
      unitLabel: "bag",
      allowFractional: false,
      priceRwf: 32000,
      stockByBranch: {
        [IDS.branchDowntown]: { currentStock: 12, inStock: true },
        [IDS.branchRemera]: { currentStock: 0, inStock: false },
      },
    },
    {
      id: IDS.productOil,
      name: "Cooking oil 5 L",
      sku: "OIL-5",
      categoryId: IDS.catCooking,
      categoryName: "Cooking oil",
      unitLabel: "bottle",
      allowFractional: false,
      priceRwf: 14500,
      stockByBranch: {
        [IDS.branchDowntown]: { currentStock: 0, inStock: false },
        [IDS.branchRemera]: { currentStock: 8, inStock: true },
      },
    },
    {
      id: IDS.productSoap,
      name: "Bar soap",
      sku: null,
      categoryId: IDS.catCleaning,
      categoryName: "Cleaning",
      unitLabel: "bar",
      allowFractional: false,
      priceRwf: 1200,
      stockByBranch: {
        [IDS.branchDowntown]: { currentStock: 0, inStock: false },
        [IDS.branchRemera]: { currentStock: 0, inStock: false },
      },
    },
  ],
};

/** A listed shop that does not accept online orders and has a single branch. */
export const closedPartnerSummary: PublicPartnerSummary = {
  id: IDS.shop2,
  name: "Milk Corner",
  slug: "milk-corner",
  location: null,
  phone: null,
  acceptsOnlineOrders: false,
  branches: [{ id: IDS.branchMilk, name: "Main shop", location: null, status: "active" }],
  productCount: 1,
  categories: ["Dairy"],
  matchingProducts: [],
};

export const closedPartnerDetail: PublicPartnerDetail = {
  ...closedPartnerSummary,
  categoriesList: [{ id: IDS.catDairy, name: "Dairy" }],
  products: [
    {
      id: IDS.productMilk,
      name: "Fresh milk 1 L",
      sku: "MILK-1",
      categoryId: IDS.catDairy,
      categoryName: "Dairy",
      unitLabel: "bottle",
      allowFractional: false,
      priceRwf: 1500,
      stockByBranch: {
        [IDS.branchMilk]: { currentStock: 0, inStock: false },
      },
    },
  ],
};

export const dailySummary: DailySummaryDto = {
  date: "2026-12-31",
  branchId: "all",
  byPaymentType: [
    { paymentMethod: "cash", saleCount: 3, totalRwf: 9000, taxTotalRwf: 0 },
    { paymentMethod: "ussd", saleCount: 1, totalRwf: 3000, taxTotalRwf: 0 },
  ],
  byCashier: [
    { cashierId: IDS.cashier, cashierName: "Aline Uwase", saleCount: 2, totalRwf: 8000 },
    { cashierId: "30303030-3030-4030-8030-303030303030", cashierName: "Eric Mugisha", saleCount: 2, totalRwf: 4000 },
  ],
};

export const stockLevels: StockLevelDto[] = [
  {
    productId: IDS.productRice,
    name: "Rice 25 kg bag",
    unitLabel: "bag",
    priceRwf: 32000,
    currentStock: 2,
    lowStockThreshold: 5,
    isLowStock: true,
  },
  {
    productId: IDS.productSoap,
    name: "Bar soap",
    unitLabel: "bar",
    priceRwf: 1200,
    currentStock: 0,
    lowStockThreshold: 10,
    isLowStock: true,
  },
];

export const cashierUsers: UserDto[] = [
  {
    id: IDS.cashier,
    tenantId: IDS.tenant,
    branchId: IDS.branchDowntown,
    name: "Aline Uwase",
    email: null,
    role: "cashier",
    isActive: true,
  },
  {
    id: "34343434-3434-4434-8434-343434343434",
    tenantId: IDS.tenant,
    branchId: IDS.branchRemera,
    name: "Eric Mugisha",
    email: null,
    role: "cashier",
    isActive: true,
  },
];
