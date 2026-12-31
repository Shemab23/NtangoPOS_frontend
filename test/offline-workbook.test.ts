import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { createSeedState } from "@/data/seed";
import {
  buildOfflineWorkbook,
  parseAdditionsFromBuffer,
  WORKBOOK_SHEETS,
  workbookToBytes,
} from "@/lib/offline-workbook";
import { SYNC_IDS } from "./fixtures";

describe("offline Excel workbook", () => {
  it("creates the workbook with all six required sheets scoped to the active branch", () => {
    const state = createSeedState();
    const { workbook, recreatedForCompany } = buildOfflineWorkbook(state);

    expect(recreatedForCompany).toBe(true);
    expect(workbook.SheetNames).toEqual([...WORKBOOK_SHEETS]);

    const infoRows = XLSX.utils.sheet_to_json<{ key: string; value: string }>(
      workbook.Sheets["Info"]!,
    );
    expect(infoRows.find((r) => r.key === "company_name")?.value).toBe(
      state.tenant.name,
    );
    expect(infoRows.find((r) => r.key === "branch_id")?.value).toBe(
      state.activeBranchId,
    );
  });

  it("preserves unimported rows in Additions when refreshing for the same company", () => {
    const state = createSeedState();
    const initial = buildOfflineWorkbook(state);

    // Owner types a restock row into Additions
    initial.workbook.Sheets["Additions"] = XLSX.utils.json_to_sheet([
      {
        type: "restock",
        product_id: SYNC_IDS.productPiece,
        quantity_delta: 12,
        reason: "Morning delivery",
      },
    ]);
    const existingBytes = workbookToBytes(initial.workbook);

    const refreshed = buildOfflineWorkbook(state, {
      existingBuffer: existingBytes,
    });
    expect(refreshed.recreatedForCompany).toBe(false);

    const additionsAfter = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      refreshed.workbook.Sheets["Additions"]!,
    );
    expect(additionsAfter).toHaveLength(1);
    expect(additionsAfter[0]?.reason).toBe("Morning delivery");
  });

  it("recreates a clean workbook when the existing file belongs to a different company", () => {
    const stateA = createSeedState();
    stateA.tenant.name = "Shop Alpha";
    const wbA = buildOfflineWorkbook(stateA);
    wbA.workbook.Sheets["Additions"] = XLSX.utils.json_to_sheet([
      {
        type: "restock",
        product_id: SYNC_IDS.productPiece,
        quantity_delta: 5,
        reason: "Alpha",
      },
    ]);
    const bytesA = workbookToBytes(wbA.workbook);

    const stateB = createSeedState();
    stateB.tenant.name = "Shop Beta";
    const wbB = buildOfflineWorkbook(stateB, { existingBuffer: bytesA });

    expect(wbB.recreatedForCompany).toBe(true);
    const additionsB = XLSX.utils.sheet_to_json(
      wbB.workbook.Sheets["Additions"]!,
    );
    expect(additionsB).toHaveLength(0);
  });

  it("validates Additions rows and rejects bad rows with their exact Excel row number", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        // Row 2: valid restock
        {
          type: "restock",
          product_id: SYNC_IDS.productPiece,
          quantity_delta: 10,
          reason: "Supplier drop",
        },
        // Row 3: invalid restock (zero quantity + missing reason)
        {
          type: "restock",
          product_id: SYNC_IDS.productPiece,
          quantity_delta: 0,
          reason: "",
        },
        // Row 4: valid new product
        {
          type: "product",
          name: "Sugar 1kg",
          unit: "kg",
          price_rwf: 1800,
          cost_rwf: 1500,
          low_stock: 5,
        },
      ]),
      "Additions",
    );

    const parsed = parseAdditionsFromBuffer(
      workbookToBytes(wb),
      SYNC_IDS.branch,
    );
    expect(parsed.valid).toHaveLength(2);
    expect(parsed.valid[0]?.rowNumber).toBe(2);
    expect(parsed.valid[1]?.rowNumber).toBe(4);

    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0]?.rowNumber).toBe(3);
    expect(parsed.errors[0]?.message).toContain("Row 3:");
  });
});
