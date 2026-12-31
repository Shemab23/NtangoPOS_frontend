import { computeCartTotals, makeCartLine } from "@/lib/cart";
import type { CartLine, Customer, PosState, Product, Sale, StockMovement, TaxGroup } from "@/lib/types";
import { kigaliIso, kigaliToday, shiftDay } from "@/lib/time";
import { buildSale, nextReceiptNo } from "@/lib/sales";
import { renderUssd } from "@/lib/ussd";

const TODAY = kigaliToday();
const YESTERDAY = shiftDay(TODAY, -1);

const branches = [
  { id: "br-kim", name: "Kimironko", code: "KIM", address: "KN 41 St, Kimironko, Kigali", open: true },
  { id: "br-nya", name: "Nyamirambo", code: "NYA", address: "KN 2 Ave, Nyamirambo, Kigali", open: true },
  { id: "br-rem", name: "Remera", code: "REM", address: "KG 11 Ave, Remera, Kigali", open: true },
] as const;

const staff: PosState["staff"] = [
  { id: "u-owner", name: "Jean-Claude Habimana", role: "owner", branchId: null, pin: null, active: true },
  { id: "u-aline", name: "Aline Uwase", role: "cashier", branchId: "br-kim", pin: "2468", active: true },
  { id: "u-eric", name: "Eric Niyonsenga", role: "cashier", branchId: "br-nya", pin: "1357", active: true },
  { id: "u-diane", name: "Diane Ingabire", role: "cashier", branchId: "br-rem", pin: "8642", active: true },
];

const categories: PosState["categories"] = [
  { id: "cat-staples", name: "Staples" },
  { id: "cat-cooking", name: "Cooking" },
  { id: "cat-fresh", name: "Fresh" },
  { id: "cat-home", name: "Household" },
];

const taxGroups: TaxGroup[] = [
  { id: "tax-vat18", name: "VAT 18%", rate: 18, mode: "inclusive" },
  { id: "tax-exempt", name: "Exempt", rate: 0, mode: "inclusive" },
];

const VAT = "tax-vat18";
const EXEMPT = "tax-exempt";

const products: Product[] = [
  { id: "p-rice25", name: "Rice 25 kg bag", categoryId: "cat-staples", unit: "bag", price: 38500, cost: 35000, lowStock: 4, taxGroupId: EXEMPT, glyph: "sack", active: true },
  { id: "p-rice1", name: "Rice 1 kg", categoryId: "cat-staples", unit: "pack", price: 2200, cost: 1900, lowStock: 10, taxGroupId: EXEMPT, glyph: "bag", active: true },
  { id: "p-potato", name: "Irish potatoes", categoryId: "cat-staples", unit: "kg", price: 850, cost: 650, lowStock: 20, taxGroupId: EXEMPT, glyph: "potato", active: true },
  { id: "p-sweet", name: "Sweet potatoes", categoryId: "cat-staples", unit: "kg", price: 600, cost: 420, lowStock: 15, taxGroupId: EXEMPT, glyph: "potato", active: true },
  { id: "p-beans", name: "Red beans", categoryId: "cat-staples", unit: "kg", price: 1800, cost: 1400, lowStock: 12, taxGroupId: VAT, glyph: "beans", active: true },
  { id: "p-maize", name: "Maize flour", categoryId: "cat-staples", unit: "kg", price: 1100, cost: 900, lowStock: 10, taxGroupId: EXEMPT, glyph: "bag", active: true },
  { id: "p-cassava", name: "Cassava flour", categoryId: "cat-staples", unit: "kg", price: 1300, cost: 1050, lowStock: 8, taxGroupId: EXEMPT, glyph: "bag", active: true },

  { id: "p-oil1", name: "Cooking oil 1 L", categoryId: "cat-cooking", unit: "bottle", price: 3400, cost: 2900, lowStock: 6, taxGroupId: VAT, glyph: "bottle", active: true },
  { id: "p-oil5", name: "Cooking oil 5 L", categoryId: "cat-cooking", unit: "bottle", price: 16500, cost: 14800, lowStock: 3, taxGroupId: VAT, glyph: "bottle", active: true },
  { id: "p-sugar", name: "Sugar 1 kg", categoryId: "cat-cooking", unit: "pack", price: 1700, cost: 1450, lowStock: 10, taxGroupId: VAT, glyph: "cube", active: true },
  { id: "p-salt", name: "Iodised salt 1 kg", categoryId: "cat-cooking", unit: "pack", price: 700, cost: 520, lowStock: 8, taxGroupId: VAT, glyph: "cube", active: true },

  { id: "p-tomato", name: "Tomatoes", categoryId: "cat-fresh", unit: "kg", price: 1200, cost: 900, lowStock: 8, taxGroupId: EXEMPT, glyph: "tomato", active: true },
  { id: "p-onion", name: "Onions", categoryId: "cat-fresh", unit: "kg", price: 1100, cost: 850, lowStock: 8, taxGroupId: EXEMPT, glyph: "onion", active: true },
  { id: "p-banana", name: "Bananas", categoryId: "cat-fresh", unit: "kg", price: 900, cost: 650, lowStock: 10, taxGroupId: EXEMPT, glyph: "banana", active: true },
  { id: "p-eggs", name: "Eggs, tray of 30", categoryId: "cat-fresh", unit: "box", price: 5800, cost: 5100, lowStock: 4, taxGroupId: EXEMPT, glyph: "eggs", active: true },
  { id: "p-milk", name: "Fresh milk 1 L", categoryId: "cat-fresh", unit: "bottle", price: 1200, cost: 1000, lowStock: 6, taxGroupId: VAT, glyph: "milk", active: true },

  { id: "p-soap", name: "Soap bar", categoryId: "cat-home", unit: "bar", price: 700, cost: 520, lowStock: 12, taxGroupId: VAT, glyph: "soap", active: true },
  { id: "p-deter", name: "Laundry powder 1 kg", categoryId: "cat-home", unit: "pack", price: 2800, cost: 2300, lowStock: 6, taxGroupId: VAT, glyph: "soap", active: true },
  { id: "p-tissue", name: "Toilet tissue 4-pack", categoryId: "cat-home", unit: "pack", price: 2500, cost: 2050, lowStock: 6, taxGroupId: VAT, glyph: "roll", active: true },
  { id: "p-candle", name: "Candles 5-pack", categoryId: "cat-home", unit: "pack", price: 1500, cost: 1150, lowStock: 6, taxGroupId: VAT, glyph: "candle", active: true },
];

const channels: PosState["channels"] = [
  {
    id: "ch-mtn",
    label: "MTN MoMoPay",
    recipientType: "merchant_code",
    recipient: "123456",
    template: "*182*8*1*{code}*{amount}#",
    accountName: "NTANGO STAPLES LTD",
    active: true,
    note: "Sample merchant code. Replace it with the shop's real MoMoPay code and test a live payment.",
  },
  {
    id: "ch-airtel",
    label: "Airtel Money",
    recipientType: "merchant_code",
    recipient: "654321",
    template: "*500#",
    accountName: "NTANGO STAPLES LTD",
    active: true,
    note: "Airtel is menu-driven. Confirm the exact merchant string with Airtel at onboarding.",
  },
  {
    id: "ch-bk",
    label: "BK Pay",
    recipientType: "merchant_code",
    recipient: "100001",
    template: "*334*8*1*{code}#",
    accountName: "NTANGO STAPLES LTD",
    active: true,
    note: "Reported template, no amount in the code. Test one live payment with BK before go-live.",
  },
  {
    id: "ch-mtn-p2p",
    label: "MTN MoMo P2P",
    recipientType: "phone",
    recipient: "0788000000",
    template: "*182*1*1*{phone}*{amount}#",
    accountName: "NTANGO STAPLES LTD",
    active: false,
    note: "Personal-number transfer. Off by default — enable only if the shop uses a registered wallet.",
  },
];

const customersSeed: Customer[] = [
  { id: "cus-claudine", name: "Claudine Mukamana", marks: 8 },
  { id: "cus-emmanuel", name: "Emmanuel Nkurunziza", marks: 4 },
  { id: "cus-josiane", name: "Josiane Umutoni", marks: 6 },
  { id: "cus-patrick", name: "Patrick Nshimiyimana", marks: 1 },
  { id: "cus-solange", name: "Solange Uwimana", marks: 3 },
];

const OPENING: Record<string, [number, number, number]> = {
  "p-rice25": [8, 5, 6],
  "p-rice1": [24, 18, 14],
  "p-potato": [22, 30, 25],
  "p-sweet": [18, 12, 15],
  "p-beans": [16, 10, 14],
  "p-maize": [14, 20, 12],
  "p-cassava": [10, 8, 9],
  "p-oil1": [12, 9, 10],
  "p-oil5": [2, 4, 3],
  "p-sugar": [15, 8, 12],
  "p-salt": [20, 14, 16],
  "p-tomato": [12, 7, 10],
  "p-onion": [10, 9, 14],
  "p-banana": [20, 16, 18],
  "p-eggs": [6, 5, 3],
  "p-milk": [5, 6, 8],
  "p-soap": [20, 15, 18],
  "p-deter": [8, 6, 9],
  "p-tissue": [10, 7, 8],
  "p-candle": [9, 8, 12],
};

const openingMovements: StockMovement[] = [];
branches.forEach((branch, branchIndex) => {
  for (const product of products) {
    const qty = OPENING[product.id]?.[branchIndex] ?? 0;
    openingMovements.push({
      id: `mv-open-${branch.id}-${product.id}`,
      branchId: branch.id,
      productId: product.id,
      qtyMilli: qty * 1000,
      kind: "opening",
      reason: "Opening stock count",
      byStaffId: "u-owner",
      at: kigaliIso(YESTERDAY, "08:00"),
    });
  }
});

function lineFor(productId: string, qty: number): CartLine {
  const product = products.find((p) => p.id === productId);
  const tax = taxGroups.find((t) => t.id === product?.taxGroupId);
  if (!product || !tax) throw new Error(`Seed product/tax missing: ${productId}`);
  return makeCartLine(product, tax, qty * 1000);
}

function seedSale(args: {
  id: string;
  day: string;
  time: string;
  branchId: string;
  cashierId: string;
  lines: CartLine[];
  customerName: string | null;
  payment: "cash" | "ussd";
  channelId?: string;
  received?: number;
  marksAfter: number | null;
  existing: Sale[];
}): Sale {
  const branch = branches.find((b) => b.id === args.branchId)!;
  const cashier = staff.find((s) => s.id === args.cashierId)!;
  const customer = args.customerName
    ? customersSeed.find((c) => c.name === args.customerName) ?? null
    : null;
  const totals = computeCartTotals(args.lines, {
    loyalty: { enabled: true, minMarks: 5, minBasket: 5000, type: "percent", value: 5 },
    customer,
  });
  const createdAt = kigaliIso(args.day, args.time);
  let payment: Sale["payment"];
  if (args.payment === "cash") {
    const received = args.received ?? totals.total;
    payment = { method: "cash", received, change: received - totals.total };
  } else {
    const channel = channels.find((c) => c.id === args.channelId)!;
    payment = {
      method: "ussd",
      channelId: channel.id,
      channelLabel: channel.label,
      accountName: channel.accountName,
      ussd: renderUssd(channel.template, channel, totals.total),
      payerName: args.customerName ?? "Walk-in payer",
      confirmedAt: createdAt,
    };
  }
  return buildSale({
    id: args.id,
    receiptNo: nextReceiptNo(args.existing, branch),
    branch,
    cashier,
    customerName: args.customerName,
    totals,
    payment,
    createdAt,
    synced: true,
    marksAfter: args.marksAfter,
  });
}

const sales: Sale[] = [];

sales.push(
  seedSale({
    id: "sale-seed-0001",
    day: YESTERDAY,
    time: "15:30",
    branchId: "br-nya",
    cashierId: "u-eric",
    lines: [lineFor("p-salt", 2), lineFor("p-soap", 1), lineFor("p-candle", 1)],
    customerName: null,
    payment: "cash",
    received: 4000,
    marksAfter: null,
    existing: sales,
  }),
);
sales.push(
  seedSale({
    id: "sale-seed-0002",
    day: YESTERDAY,
    time: "16:10",
    branchId: "br-kim",
    cashierId: "u-aline",
    lines: [lineFor("p-oil5", 1), lineFor("p-sugar", 2), lineFor("p-tissue", 1)],
    customerName: "Josiane Umutoni",
    payment: "cash",
    received: 25000,
    marksAfter: 6,
    existing: sales,
  }),
);
sales.push(
  seedSale({
    id: "sale-seed-0003",
    day: TODAY,
    time: "09:12",
    branchId: "br-kim",
    cashierId: "u-aline",
    lines: [lineFor("p-rice1", 1), lineFor("p-sugar", 1), lineFor("p-soap", 2)],
    customerName: null,
    payment: "cash",
    received: 6000,
    marksAfter: null,
    existing: sales,
  }),
);
sales.push(
  seedSale({
    id: "sale-seed-0004",
    day: TODAY,
    time: "09:40",
    branchId: "br-nya",
    cashierId: "u-eric",
    lines: [lineFor("p-maize", 2), lineFor("p-beans", 1), lineFor("p-tomato", 1.5)],
    customerName: "Emmanuel Nkurunziza",
    payment: "cash",
    received: 6000,
    marksAfter: 4,
    existing: sales,
  }),
);
sales.push(
  seedSale({
    id: "sale-seed-0005",
    day: TODAY,
    time: "10:05",
    branchId: "br-kim",
    cashierId: "u-aline",
    lines: [lineFor("p-potato", 2), lineFor("p-oil1", 2), lineFor("p-rice1", 1)],
    customerName: "Claudine Mukamana",
    payment: "ussd",
    channelId: "ch-mtn",
    marksAfter: 8,
    existing: sales,
  }),
);
sales.push(
  seedSale({
    id: "sale-seed-0006",
    day: TODAY,
    time: "10:25",
    branchId: "br-rem",
    cashierId: "u-diane",
    lines: [lineFor("p-eggs", 1), lineFor("p-milk", 2)],
    customerName: null,
    payment: "ussd",
    channelId: "ch-bk",
    marksAfter: null,
    existing: sales,
  }),
);

export function createSeedState(): PosState {
  return {
    tenant: {
      name: "Ntango Staples",
      plan: "Pilot · Freemium",
      status: "Active — opened manually",
      flags: {
        maxBranches: 3,
        maxUsers: 6,
        historyDays: 90,
        receiptBranding: true,
        loyaltyDiscounts: true,
        advancedExports: true,
      },
    },
    branches: branches.map((b) => ({ ...b })),
    staff: staff.map((s) => ({ ...s })),
    categories: categories.map((c) => ({ ...c })),
    taxGroups: taxGroups.map((t) => ({ ...t })),
    products: products.map((p) => ({ ...p })),
    channels: channels.map((c) => ({ ...c })),
    customers: customersSeed.map((c) => ({ ...c })),
    loyalty: { enabled: true, minMarks: 5, minBasket: 5000, type: "percent", value: 5 },
    receiptSettings: {
      shopName: "Ntango Staples",
      headerLine: "Your neighbourhood staple shop",
      footerLine: "Murakoze cyane — come back soon.",
      phone: "+250 788 000 000",
      address: "KN 41 St, Kimironko, Kigali",
      tin: "102345678",
      showTin: true,
      showTax: true,
      showCashier: true,
      logoDataUrl: null,
    },
    stockMovements: openingMovements.map((m) => ({ ...m })),
    sales,
    intents: [],
    cart: [],
    cartCustomer: null,
    activeBranchId: "br-kim",
    cashierId: "u-aline",
    auditLog: [],
    device: {
      online: true,
      offlineSim: false,
      lastSyncAt: kigaliIso(TODAY, "08:00"),
      syncing: false,
    },
    hydrated: false,
  };
}
