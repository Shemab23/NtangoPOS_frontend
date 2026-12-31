import { afterEach, describe, expect, it, vi } from "vitest";
import { setApiToken } from "@/api/client";
import { uploadOutboxRequest } from "@/api/sales";
import type { UploadSaleBody } from "@/api/schemas";
import { IDS } from "./fixtures";

const BODY_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function saleBody(): UploadSaleBody {
  return {
    id: BODY_ID,
    branchId: IDS.branchDowntown,
    cashierId: IDS.cashier,
    receiptNumber: "TST-0001",
    subtotalRwf: 1000,
    discountRwf: 0,
    taxTotalRwf: 0,
    totalRwf: 1000,
    paymentMethod: "cash",
    cashReceivedRwf: 1000,
    changeGivenRwf: 0,
    deviceCreatedAt: "2026-12-31T10:00:00.000Z",
    items: [
      {
        productId: IDS.productSoap,
        productName: "Bar soap",
        unitLabel: "bar",
        unitPriceRwf: 1000,
        quantity: 1,
        taxName: "Exempt",
        taxRatePercent: 0,
        taxMode: "inclusive",
        taxAmountRwf: 0,
        roundedLineTotalRwf: 1000,
      },
    ],
  };
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  setApiToken(null);
  vi.restoreAllMocks();
});

describe("uploadOutboxRequest", () => {
  it("POSTs { sales } to /api/sales/sync/outbox and validates the per-id results", async () => {
    setApiToken("test-token");
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          processed: 1,
          results: [{ id: BODY_ID, status: "synced", deduplicated: false }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await uploadOutboxRequest([saleBody()]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new URL(url).pathname).toBe("/api/sales/sync/outbox");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-token");
    const body = JSON.parse(String(init.body)) as { sales: UploadSaleBody[] };
    expect(body.sales).toHaveLength(1);
    expect(body.sales[0]?.id).toBe(BODY_ID);
    expect(result.processed).toBe(1);
    expect(result.results[0]).toMatchObject({ id: BODY_ID, status: "synced" });
  });

  it("rejects an invalid sale body before touching the network", async () => {
    setApiToken("test-token");
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const invalid = { ...saleBody(), id: "not-a-uuid" } as unknown as UploadSaleBody;
    await expect(uploadOutboxRequest([invalid])).rejects.toMatchObject({ code: "INVALID_BODY" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
