import * as XLSX from "xlsx";
import {
  adjustBodySchema,
  productBodySchema,
  restockBodySchema,
  type AdjustBody,
  type ProductBody,
  type RestockBody,
} from "@/api/schemas";
import { tillStockLevels } from "@/lib/stock";
import { HOUR_MS } from "@/lib/time";
import type { PosState } from "@/lib/types";

const DAY_MS = 24 * HOUR_MS;

export const WORKBOOK_FILENAME = "ntangopos-offline.xlsx";
export const WORKBOOK_SHEETS = [
  "Info",
  "Products",
  "Stock",
  "Customers",
  "PendingSales",
  "Additions",
] as const;

const HANDLE_DB_NAME = "ntangopos.workbook.handles";
const HANDLE_STORE_NAME = "handles";
const HANDLE_KEY = "offline-dir";

/** Minimal File System Access interfaces so TypeScript compiles cleanly everywhere. */
export interface WritableFileStreamLike {
  write(data: ArrayBuffer | Uint8Array): Promise<void>;
  close(): Promise<void>;
}

export interface FileHandleLike {
  getFile(): Promise<File>;
  createWritable(): Promise<WritableFileStreamLike>;
}

export interface DirectoryHandleLike {
  name: string;
  queryPermission?(desc?: {
    mode?: "read" | "readwrite";
  }): Promise<PermissionState>;
  requestPermission?(desc?: {
    mode?: "read" | "readwrite";
  }): Promise<PermissionState>;
  getFileHandle(
    name: string,
    options?: { create?: boolean },
  ): Promise<FileHandleLike>;
}

export type AdditionRowItem =
  | { rowNumber: number; kind: "product"; label: string; payload: ProductBody }
  | { rowNumber: number; kind: "restock"; label: string; payload: RestockBody }
  | { rowNumber: number; kind: "adjust"; label: string; payload: AdjustBody };

export interface AdditionRowError {
  rowNumber: number;
  message: string;
}

export interface ParsedAdditionsResult {
  valid: AdditionRowItem[];
  errors: AdditionRowError[];
}

export interface SyncWorkbookOutcome {
  status: "written" | "skipped_unchanged" | "no_folder" | "locked_or_denied";
  message: string;
  recreatedForCompany?: boolean;
}

const ADDITIONS_HEADERS = [
  "type",
  "product_id",
  "name",
  "sku",
  "unit",
  "price_rwf",
  "cost_rwf",
  "low_stock",
  "quantity_delta",
  "reason",
] as const;

/** Lightweight fingerprint so we only rewrite the workbook when relevant data changed. */
export function fingerprintWorkbookState(state: PosState): string {
  const branchId = state.activeBranchId;
  const pendingCount = state.sales.filter(
    (s) => !s.synced && s.branchId === branchId,
  ).length;
  const activeProducts = state.products.filter((p) => p.active).length;
  return [
    state.tenant.name,
    branchId,
    state.device.lastPullAt ?? "none",
    state.device.lastPushAt ?? "none",
    pendingCount,
    activeProducts,
  ].join("|");
}

function readExistingInfoAndAdditions(buffer: ArrayBuffer | Uint8Array): {
  companyName: string | null;
  additionRows: Record<string, unknown>[];
} {
  try {
    const wb = XLSX.read(buffer, { type: "array" });
    const infoSheet = wb.Sheets["Info"];
    let companyName: string | null = null;
    if (infoSheet) {
      const infoRows = XLSX.utils.sheet_to_json<{
        key?: string;
        value?: string;
      }>(infoSheet);
      const row = infoRows.find(
        (r) => String(r.key ?? "").trim() === "company_name",
      );
      if (row && typeof row.value === "string") {
        companyName = row.value.trim();
      }
    }

    const additionsSheet = wb.Sheets["Additions"];
    const additionRows = additionsSheet
      ? XLSX.utils.sheet_to_json<Record<string, unknown>>(additionsSheet, {
          defval: "",
        })
      : [];

    return { companyName, additionRows };
  } catch {
    return { companyName: null, additionRows: [] };
  }
}

/**
 * Builds the 6-sheet offline workbook scoped to the active branch and last 24h
 * so multi-year shops stay light and fast. Preserves existing `Additions` rows
 * when the existing workbook belongs to the same company.
 */
export function buildOfflineWorkbook(
  state: PosState,
  options: {
    existingBuffer?: ArrayBuffer | Uint8Array | null;
    clearAdditions?: boolean;
    now?: number;
  } = {},
): { workbook: XLSX.WorkBook; recreatedForCompany: boolean } {
  const now = options.now ?? Date.now();
  const branch =
    state.branches.find((b) => b.id === state.activeBranchId) ??
    state.branches[0];
  const branchId = branch?.id ?? state.activeBranchId;
  const stockLevels = tillStockLevels(state, branchId);

  let preservedAdditions: Record<string, unknown>[] = [];
  let recreatedForCompany = false;

  if (options.existingBuffer) {
    const existing = readExistingInfoAndAdditions(options.existingBuffer);
    if (
      existing.companyName &&
      existing.companyName.toLowerCase() ===
        state.tenant.name.trim().toLowerCase()
    ) {
      if (!options.clearAdditions) {
        preservedAdditions = existing.additionRows;
      }
    } else {
      recreatedForCompany = true;
    }
  } else {
    recreatedForCompany = true;
  }

  const wb = XLSX.utils.book_new();

  // 1. Info
  const infoRows = [
    { key: "company_name", value: state.tenant.name },
    { key: "branch_id", value: branchId },
    { key: "branch_name", value: branch?.name ?? "" },
    { key: "exported_at", value: new Date(now).toISOString() },
    { key: "last_pull_at", value: state.device.lastPullAt ?? "never" },
    { key: "scope", value: "Active branch & last 24h sales" },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(infoRows), "Info");

  // 2. Products (active only)
  const categoryMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const productRows = state.products
    .filter((p) => p.active)
    .map((p) => ({
      product_id: p.id,
      name: p.name,
      category: categoryMap.get(p.categoryId) ?? "",
      unit: p.unit,
      price_rwf: p.price,
      cost_rwf: p.cost,
      low_stock: p.lowStock,
    }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(productRows, {
      header: [
        "product_id",
        "name",
        "category",
        "unit",
        "price_rwf",
        "cost_rwf",
        "low_stock",
      ],
    }),
    "Products",
  );

  // 3. Stock (active branch only)
  const stockRows = state.products
    .filter((p) => p.active)
    .map((p) => {
      const qtyMilli = stockLevels[p.id] ?? 0;
      return {
        branch_id: branchId,
        product_id: p.id,
        product_name: p.name,
        unit: p.unit,
        qty_available: Number((qtyMilli / 1000).toFixed(3)),
        low_stock_threshold: p.lowStock,
      };
    });
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(stockRows, {
      header: [
        "branch_id",
        "product_id",
        "product_name",
        "unit",
        "qty_available",
        "low_stock_threshold",
      ],
    }),
    "Stock",
  );

  // 4. Customers
  const customerRows = state.customers.map((c) => ({
    customer_id: c.id,
    name: c.name,
    loyalty_marks: c.marks,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(customerRows, {
      header: ["customer_id", "name", "loyalty_marks"],
    }),
    "Customers",
  );

  // 5. PendingSales (unsynced + last 24h branch sales, capped at 200 rows)
  const cutoff = now - DAY_MS;
  const recentBranchSales = state.sales
    .filter((s) => {
      if (s.branchId !== branchId) return false;
      if (!s.synced) return true;
      const createdMs = Date.parse(s.createdAt);
      return Number.isFinite(createdMs) && createdMs >= cutoff;
    })
    .slice(0, 200);

  const pendingSaleRows = recentBranchSales.map((s) => ({
    sale_id: s.id,
    receipt_no: s.receiptNo,
    created_at: s.createdAt,
    cashier: s.cashierName,
    customer: s.customerName ?? "",
    payment_method: s.payment.method,
    total_rwf: s.total,
    synced: s.synced ? "yes" : "no",
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(pendingSaleRows, {
      header: [
        "sale_id",
        "receipt_no",
        "created_at",
        "cashier",
        "customer",
        "payment_method",
        "total_rwf",
        "synced",
      ],
    }),
    "PendingSales",
  );

  // 6. Additions (preserved untouched until imported)
  const additionsSheet = XLSX.utils.json_to_sheet(preservedAdditions, {
    header: [...ADDITIONS_HEADERS],
  });
  XLSX.utils.book_append_sheet(wb, additionsSheet, "Additions");

  return { workbook: wb, recreatedForCompany };
}

export function workbookToBytes(wb: XLSX.WorkBook): Uint8Array {
  const out = XLSX.write(wb, {
    bookType: "xlsx",
    type: "array",
  }) as ArrayBuffer;
  return new Uint8Array(out);
}

/**
 * Parses and validates rows typed into the `Additions` sheet.
 * Rejects invalid rows with their 1-based Excel row number (row 1 = header, row 2+ = data).
 */
export function parseAdditionsFromBuffer(
  buffer: ArrayBuffer | Uint8Array,
  branchId: string,
): ParsedAdditionsResult {
  const wb = XLSX.read(buffer, { type: "array" });
  const sheet = wb.Sheets["Additions"];
  if (!sheet) {
    return {
      valid: [],
      errors: [
        {
          rowNumber: 1,
          message: 'Sheet "Additions" was not found in the workbook.',
        },
      ],
    };
  }

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
  });

  const valid: AdditionRowItem[] = [];
  const errors: AdditionRowError[] = [];

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // Row 1 is headers
    const values = Object.values(raw).map((v) => String(v ?? "").trim());
    if (values.every((v) => v === "")) return; // Skip completely blank rows

    const kind = String(raw.type ?? "")
      .trim()
      .toLowerCase();
    const productId = String(raw.product_id ?? "").trim();
    const name = String(raw.name ?? "").trim();
    const sku = String(raw.sku ?? "").trim();
    const unitLabel = String(raw.unit ?? "pc").trim() || "pc";
    const priceRaw = String(raw.price_rwf ?? "").trim();
    const costRaw = String(raw.cost_rwf ?? "").trim();
    const lowStockRaw = String(raw.low_stock ?? "").trim();
    const deltaRaw = String(raw.quantity_delta ?? "").trim();
    const reason = String(raw.reason ?? "").trim();

    if (kind === "product") {
      const priceRwf = Number(priceRaw);
      const costRwf = costRaw === "" ? null : Number(costRaw);
      const lowStockThreshold = lowStockRaw === "" ? 0 : Number(lowStockRaw);

      const parsed = productBodySchema.safeParse({
        name,
        sku: sku === "" ? null : sku,
        unitLabel,
        priceRwf,
        costRwf,
        lowStockThreshold,
        isActive: true,
      });

      if (!parsed.success) {
        errors.push({
          rowNumber,
          message: `Row ${rowNumber}: ${parsed.error.issues[0]?.message ?? "Invalid product fields"}`,
        });
        return;
      }

      valid.push({
        rowNumber,
        kind: "product",
        label: `New product: ${parsed.data.name} (${parsed.data.priceRwf.toLocaleString()} RWF)`,
        payload: parsed.data,
      });
      return;
    }

    if (kind === "restock") {
      const quantity = Number(deltaRaw);
      const parsed = restockBodySchema.safeParse({
        branchId,
        productId,
        quantity,
        reason,
      });

      if (!parsed.success) {
        errors.push({
          rowNumber,
          message: `Row ${rowNumber}: ${parsed.error.issues[0]?.message ?? "Invalid restock fields"}`,
        });
        return;
      }

      valid.push({
        rowNumber,
        kind: "restock",
        label: `Restock +${parsed.data.quantity} (${parsed.data.reason})`,
        payload: parsed.data,
      });
      return;
    }

    if (kind === "adjust") {
      const quantityDelta = Number(deltaRaw);
      const parsed = adjustBodySchema.safeParse({
        branchId,
        productId,
        quantityDelta,
        reason,
      });

      if (!parsed.success) {
        errors.push({
          rowNumber,
          message: `Row ${rowNumber}: ${parsed.error.issues[0]?.message ?? "Invalid stock adjustment"}`,
        });
        return;
      }

      const sign = parsed.data.quantityDelta > 0 ? "+" : "";
      valid.push({
        rowNumber,
        kind: "adjust",
        label: `Adjust ${sign}${parsed.data.quantityDelta} (${parsed.data.reason})`,
        payload: parsed.data,
      });
      return;
    }

    errors.push({
      rowNumber,
      message: `Row ${rowNumber}: type must be "product", "restock", or "adjust" (got "${kind || "blank"}").`,
    });
  });

  return { valid, errors };
}

// ---------------------------------------------------------------------------
// File System Access API + IndexedDB persistence (Chrome / Edge / Android)
// ---------------------------------------------------------------------------

export function supportsDirectoryPicker(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof (window as unknown as { showDirectoryPicker?: unknown })
      .showDirectoryPicker === "function"
  );
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(HANDLE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(HANDLE_STORE_NAME)) {
        db.createObjectStore(HANDLE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveDirectoryHandle(
  handle: DirectoryHandleLike,
): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openHandleDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HANDLE_STORE_NAME, "readwrite");
    tx.objectStore(HANDLE_STORE_NAME).put(handle, HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadDirectoryHandle(): Promise<DirectoryHandleLike | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    const db = await openHandleDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(HANDLE_STORE_NAME, "readonly");
      const req = tx.objectStore(HANDLE_STORE_NAME).get(HANDLE_KEY);
      req.onsuccess = () =>
        resolve((req.result as DirectoryHandleLike | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function pickAndSaveWorkbookFolder(): Promise<DirectoryHandleLike | null> {
  if (!supportsDirectoryPicker()) return null;
  const picker = (
    window as unknown as {
      showDirectoryPicker: (opts?: {
        mode?: "read" | "readwrite";
      }) => Promise<DirectoryHandleLike>;
    }
  ).showDirectoryPicker;
  const dir = await picker({ mode: "readwrite" });
  await saveDirectoryHandle(dir);
  return dir;
}

export async function syncWorkbookToFolder(
  dir: DirectoryHandleLike,
  state: PosState,
  options: { clearAdditions?: boolean; requestPermission?: boolean } = {},
): Promise<SyncWorkbookOutcome> {
  try {
    if (dir.queryPermission) {
      let perm = await dir.queryPermission({ mode: "readwrite" });
      if (
        perm !== "granted" &&
        options.requestPermission &&
        dir.requestPermission
      ) {
        perm = await dir.requestPermission({ mode: "readwrite" });
      }
      if (perm !== "granted") {
        return {
          status: "locked_or_denied",
          message:
            "Folder permission needed after restart — click Grant folder access to update Excel.",
        };
      }
    }

    const fileHandle = await dir.getFileHandle(WORKBOOK_FILENAME, {
      create: true,
    });
    let existingBuffer: ArrayBuffer | null = null;
    try {
      const existingFile = await fileHandle.getFile();
      if (existingFile.size > 0) {
        existingBuffer = await existingFile.arrayBuffer();
      }
    } catch {
      existingBuffer = null;
    }

    const { workbook, recreatedForCompany } = buildOfflineWorkbook(state, {
      existingBuffer,
      clearAdditions: options.clearAdditions,
    });
    const bytes = workbookToBytes(workbook);
    const writable = await fileHandle.createWritable();
    await writable.write(bytes);
    await writable.close();

    return {
      status: "written",
      recreatedForCompany,
      message: recreatedForCompany
        ? `Created ${WORKBOOK_FILENAME} for ${state.tenant.name}.`
        : `Updated ${WORKBOOK_FILENAME}.`,
    };
  } catch {
    return {
      status: "locked_or_denied",
      message: `Could not write ${WORKBOOK_FILENAME} (close it if open in Excel). Selling continues normally.`,
    };
  }
}

export function triggerWorkbookDownload(state: PosState): void {
  const { workbook } = buildOfflineWorkbook(state);
  const bytes = workbookToBytes(workbook);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = WORKBOOK_FILENAME;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
