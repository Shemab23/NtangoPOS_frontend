import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiRequest, buildApiUrl, getApiToken, pingBackend, setApiToken } from "@/api/client";
import { ApiError, apiErrorMessage, isOfflineError, toApiError } from "@/api/errors";
import {
  CACHE_PREFIX,
  cacheKeyFor,
  clearApiCache,
  createMemoryCacheStorage,
  readCached,
  writeCached,
} from "@/api/cache";
import { fetchPartner, fetchPartners } from "@/api/partners";
import { loginOwnerRequest, loginStaffPinRequest } from "@/api/auth";
import { createContactReportRequest, fetchPublicTenants } from "@/api/public";
import {
  createContactReportBodySchema,
  ownerLoginBodySchema,
  partnersResponseSchema,
  partnerResponseSchema,
  publicTenantsResponseSchema,
  staffPinLoginBodySchema,
} from "@/api/schemas";
import { IDS, partnerDetail, partnerSummary } from "./fixtures";

afterEach(() => {
  setApiToken(null);
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("buildApiUrl", () => {
  it("joins the base, path and only the defined query values", () => {
    expect(buildApiUrl("/api/public/partners", { q: "flour", onlineOnly: "true", missing: undefined, empty: null }, "http://localhost:4000/")).toBe(
      "http://localhost:4000/api/public/partners?q=flour&onlineOnly=true",
    );
  });

  it("adds a leading slash to a bare path and omits the question mark with no query", () => {
    expect(buildApiUrl("api/health", undefined, "http://localhost:4000")).toBe("http://localhost:4000/api/health");
  });

  it("encodes query values", () => {
    expect(buildApiUrl("/api/public/partners", { q: "cooking oil & soap" }, "http://x.test")).toBe(
      "http://x.test/api/public/partners?q=cooking+oil+%26+soap",
    );
  });
});

describe("apiRequest wrapper", () => {
  it("validates the request body against bodySchema before calling fetch", async () => {
    const fetchImpl = vi.fn();
    await expect(
      apiRequest({
        method: "POST",
        path: "/api/auth/owner/login",
        body: { email: "not-an-email", password: "x" },
        bodySchema: ownerLoginBodySchema,
        responseSchema: z.object({ ok: z.boolean() }),
        auth: false,
        fetchImpl,
      }),
    ).rejects.toMatchObject({ code: "INVALID_BODY", kind: "validation", message: "Enter a valid email address" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("refuses protected requests when no bearer token is set", async () => {
    const fetchImpl = vi.fn();
    setApiToken(null);
    await expect(
      apiRequest({ method: "GET", path: "/api/branches", responseSchema: z.array(z.unknown()), fetchImpl }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED", status: 401, kind: "unauthorized" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends the bearer token, JSON body and validates the response", async () => {
    setApiToken("owner-token");
    const fetchImpl = vi.fn(async () => jsonResponse({ ok: true }));
    const data = await apiRequest({
      method: "PATCH",
      path: "/api/tenant/settings",
      body: { isPartner: true },
      bodySchema: z.object({ isPartner: z.boolean() }),
      responseSchema: z.object({ ok: z.boolean() }),
      baseUrl: "http://backend.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(data).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://backend.test/api/tenant/settings");
    expect(init.method).toBe("PATCH");
    expect(init.body).toBe(JSON.stringify({ isPartner: true }));
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer owner-token");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers.Accept).toBe("application/json");
  });

  it("does not attach Authorization on public (auth: false) endpoints", async () => {
    setApiToken("stale-token");
    const fetchImpl = vi.fn(async () => jsonResponse({ partners: [partnerSummary] }));
    await apiRequest({
      method: "GET",
      path: "/api/public/partners",
      responseSchema: partnersResponseSchema,
      auth: false,
      baseUrl: "http://backend.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("maps an error payload + issues into an ApiError with a readable message", async () => {
    const fetchImpl = async () =>
      jsonResponse({ error: "VALIDATION_ERROR", message: "Invalid request", issues: [{ path: ["pin"], message: "PIN must be 4 to 6 digits" }] }, 422);
    const failure = await apiRequest({
      method: "POST",
      path: "/api/auth/cashier/login",
      body: {},
      responseSchema: z.object({}),
      auth: false,
      baseUrl: "http://backend.test",
      fetchImpl,
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    const apiError = failure as ApiError;
    expect(apiError.code).toBe("VALIDATION_ERROR");
    expect(apiError.status).toBe(422);
    expect(apiError.kind).toBe("validation");
    expect(apiErrorMessage(apiError)).toBe("PIN must be 4 to 6 digits");
    expect(isOfflineError(apiError)).toBe(false);
  });

  it("maps a 401 without a JSON body to an unauthorized ApiError", async () => {
    const fetchImpl = async () => new Response("Unauthorized", { status: 401 });
    const failure = await apiRequest({
      method: "GET",
      path: "/api/branches",
      token: "bad",
      responseSchema: z.object({}),
      baseUrl: "http://backend.test",
      fetchImpl,
    }).catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 401, kind: "unauthorized", code: "HTTP_401" });
  });

  it("turns a network failure into an offline ApiError", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const failure = await apiRequest({
      method: "GET",
      path: "/api/public/partners",
      responseSchema: z.object({}),
      auth: false,
      baseUrl: "http://backend.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).kind).toBe("offline");
    expect((failure as ApiError).code).toBe("NETWORK");
    expect(isOfflineError(failure)).toBe(true);
  });

  it("rejects a response that does not match the intended type", async () => {
    const fetchImpl = async () => jsonResponse({ partners: [{ id: "not-a-uuid", name: "X" }] });
    const failure = await apiRequest({
      method: "GET",
      path: "/api/public/partners",
      responseSchema: partnersResponseSchema,
      auth: false,
      baseUrl: "http://backend.test",
      fetchImpl,
    }).catch((error: unknown) => error);
    expect(failure).toMatchObject({ code: "INVALID_RESPONSE", kind: "invalid_response", status: 200 });
  });

  it("returns plain text when responseType is text (CSV export)", async () => {
    const fetchImpl = async () => new Response("sku,name\nRICE-25,Rice\n", { status: 200 });
    const text = await apiRequest({
      method: "GET",
      path: "/api/reports/sales.csv",
      responseSchema: z.string(),
      responseType: "text",
      token: "owner-token",
      baseUrl: "http://backend.test",
      fetchImpl,
    });
    expect(text).toBe("sku,name\nRICE-25,Rice\n");
  });

  it("times out and reports a timeout ApiError", async () => {
    const fetchImpl = (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    const failure = await apiRequest({
      method: "GET",
      path: "/api/slow",
      token: "t",
      responseSchema: z.object({}),
      baseUrl: "http://backend.test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      timeoutMs: 5,
    }).catch((error: unknown) => error);
    expect(failure).toMatchObject({ code: "TIMEOUT", kind: "timeout" });
  });
});

describe("pingBackend", () => {
  it("resolves when the server answers, even with 401", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 401 }));
    await expect(pingBackend({ baseUrl: "http://backend.test", fetchImpl: fetchImpl as unknown as typeof fetch })).resolves.toBeUndefined();
    const [url] = fetchImpl.mock.calls[0] as unknown as [string];
    expect(url).toBe("http://backend.test/api/auth/me");
  });

  it("rejects with an offline error when the network is unreachable", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(
      pingBackend({ baseUrl: "http://backend.test", fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toMatchObject({ kind: "offline" });
  });
});

describe("public partner API helpers", () => {
  it("fetchPartners sends q + onlineOnly and returns the parsed list", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ partners: [partnerSummary] }));
    const original = globalThis.fetch;
    globalThis.fetch = fetchImpl as unknown as typeof fetch;
    try {
      const previous = process.env.NEXT_PUBLIC_BACKEND_URL;
      process.env.NEXT_PUBLIC_BACKEND_URL = "http://backend.test";
      try {
        const result = await fetchPartners({ q: "  flour ", onlineOnly: true });
        expect(result).toEqual([partnerSummary]);
      } finally {
        if (previous === undefined) delete process.env.NEXT_PUBLIC_BACKEND_URL;
        else process.env.NEXT_PUBLIC_BACKEND_URL = previous;
      }
    } finally {
      globalThis.fetch = original;
    }
    const [url] = fetchImpl.mock.calls[0] as unknown as [string];
    expect(url).toBe("http://backend.test/api/public/partners?q=flour&onlineOnly=true");
  });

  it("fetchPartners omits empty params", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ partners: [] }));
    const original = globalThis.fetch;
    globalThis.fetch = fetchImpl as unknown as typeof fetch;
    try {
      const previous = process.env.NEXT_PUBLIC_BACKEND_URL;
      process.env.NEXT_PUBLIC_BACKEND_URL = "http://backend.test";
      try {
        await fetchPartners({ q: "   ", onlineOnly: false });
      } finally {
        if (previous === undefined) delete process.env.NEXT_PUBLIC_BACKEND_URL;
        else process.env.NEXT_PUBLIC_BACKEND_URL = previous;
      }
    } finally {
      globalThis.fetch = original;
    }
    const [url] = fetchImpl.mock.calls[0] as unknown as [string];
    expect(url).toBe("http://backend.test/api/public/partners");
  });

  it("fetchPartner encodes the slug and validates the detail payload", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ partner: partnerDetail }));
    const original = globalThis.fetch;
    globalThis.fetch = fetchImpl as unknown as typeof fetch;
    try {
      const previous = process.env.NEXT_PUBLIC_BACKEND_URL;
      process.env.NEXT_PUBLIC_BACKEND_URL = "http://backend.test";
      try {
        const partner = await fetchPartner("anme-trading-demo");
        expect(partner.id).toBe(IDS.shop);
        expect(partner.products).toHaveLength(3);
      } finally {
        if (previous === undefined) delete process.env.NEXT_PUBLIC_BACKEND_URL;
        else process.env.NEXT_PUBLIC_BACKEND_URL = previous;
      }
    } finally {
      globalThis.fetch = original;
    }
    const [url] = fetchImpl.mock.calls[0] as unknown as [string];
    expect(url).toBe("http://backend.test/api/public/partners/anme-trading-demo");
  });

  it("accepts the fixture shapes in the wire schemas", () => {
    expect(partnerResponseSchema.safeParse({ partner: partnerDetail }).success).toBe(true);
    expect(partnersResponseSchema.safeParse({ partners: [partnerSummary] }).success).toBe(true);
    expect(partnersResponseSchema.safeParse({ partners: [{ ...partnerSummary, acceptsOnlineOrders: "yes" }] }).success).toBe(false);
  });
});

describe("owner login request", () => {
  it("posts to /api/auth/owner/login without an Authorization header", async () => {
    setApiToken("old-token");
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        token: "a.b.c",
        mustChangePassword: true,
        user: { id: IDS.cashier, tenantId: IDS.tenant, name: "Jean Claude", email: "owner@anme-demo.rw", role: "owner", isActive: true },
        tenant: {
          id: IDS.tenant,
          name: "ANME Trading Group",
          slug: "anme-trading",
          kind: "grocery",
          logoUrl: null,
          businessAddress: "KN 3 Rd, Kigali",
          branches: [{ id: IDS.branchDowntown, name: "Downtown HQ", location: "KN 3 Rd" }],
        },
      }),
    );
    const original = globalThis.fetch;
    globalThis.fetch = fetchImpl as unknown as typeof fetch;
    const previous = process.env.NEXT_PUBLIC_BACKEND_URL;
    process.env.NEXT_PUBLIC_BACKEND_URL = "http://backend.test";
    try {
      const result = await loginOwnerRequest({ email: "owner@anme-demo.rw", password: "DemoOwner2026!" });
      expect(result.mustChangePassword).toBe(true);
      expect(getApiToken()).toBe("old-token"); // the request never mutates the in-memory token
    } finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_BACKEND_URL;
      else process.env.NEXT_PUBLIC_BACKEND_URL = previous;
      globalThis.fetch = original;
    }
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://backend.test/api/auth/owner/login");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(JSON.parse(String(init.body))).toEqual({ email: "owner@anme-demo.rw", password: "DemoOwner2026!" });
  });
});

describe("public tenants, staff PIN login and contact reports", () => {
  const publicTenant = {
    id: IDS.tenant,
    name: "ANME Trading Group",
    slug: "anme-trading",
    kind: "grocery",
    logoUrl: "https://cdn.example.test/anme.webp",
    businessAddress: "KN 3 Rd, Kigali",
    branches: [{ id: IDS.branchDowntown, name: "Downtown HQ", location: "KN 3 Rd" }],
  };

  it("accepts the public tenant picker payload without exposing private settings", () => {
    const parsed = publicTenantsResponseSchema.parse({ tenants: [publicTenant] });
    expect(parsed.tenants[0]).toMatchObject({ slug: "anme-trading", kind: "grocery" });
    expect(publicTenantsResponseSchema.safeParse({ tenants: [{ ...publicTenant, branches: "none" }] }).success).toBe(false);
  });

  it("validates and normalises the staff PIN login body (business + PIN only)", () => {
    expect(staffPinLoginBodySchema.parse({ tenantSlug: "  ANME-Trading ", pin: "1234" })).toEqual({
      tenantSlug: "anme-trading",
      pin: "1234",
    });
    expect(staffPinLoginBodySchema.safeParse({ tenantSlug: "anme-trading", pin: "12" }).success).toBe(false);
    expect(staffPinLoginBodySchema.safeParse({ tenantSlug: "anme-trading", pin: "12ab" }).success).toBe(false);
    expect(staffPinLoginBodySchema.safeParse({ tenantSlug: "a", pin: "1234" }).success).toBe(false);
  });

  it("validates contact reports for bugs and client incidents", () => {
    expect(createContactReportBodySchema.parse({ message: "The till froze" }).category).toBe("other");
    expect(
      createContactReportBodySchema.parse({
        category: "client_incident",
        shopName: "ANME",
        pagePath: "/partners",
        message: "A customer could not dial the USSD QR",
      }),
    ).toMatchObject({ category: "client_incident", message: "A customer could not dial the USSD QR" });
    expect(createContactReportBodySchema.safeParse({ category: "bug", message: "hi" }).success).toBe(false);
    expect(
      createContactReportBodySchema.safeParse({ category: "bug", email: "not-an-email", message: "Long enough" }).success,
    ).toBe(false);
    expect(createContactReportBodySchema.safeParse({ category: "unknown", message: "Long enough" }).success).toBe(false);
  });

  it("posts reports and staff logins without an Authorization header", async () => {
    setApiToken("stale-token");
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          report: {
            id: IDS.cashier,
            category: "bug",
            message: "The till froze",
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          token: "a.b.c",
          user: { id: IDS.cashier, tenantId: IDS.tenant, branchId: IDS.branchDowntown, name: "Aline Uwase", role: "cashier", isActive: true },
          branch: { id: IDS.branchDowntown, tenantId: IDS.tenant, name: "Downtown HQ", status: "active" },
          tenant: { id: IDS.tenant, name: "ANME", slug: "anme-trading", kind: "grocery", logoUrl: null },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ tenants: [publicTenant] }));
    const original = globalThis.fetch;
    globalThis.fetch = fetchImpl as unknown as typeof fetch;
    const previous = process.env.NEXT_PUBLIC_BACKEND_URL;
    process.env.NEXT_PUBLIC_BACKEND_URL = "http://backend.test";
    try {
      const report = await createContactReportRequest({ category: "bug", message: "The till froze" });
      expect(report.report.message).toBe("The till froze");
      const staff = await loginStaffPinRequest({ tenantSlug: " anme-trading ", pin: "1234" });
      expect(staff.user.role).toBe("cashier");
      expect(staff.branch.name).toBe("Downtown HQ");
      const tenants = await fetchPublicTenants();
      expect(tenants[0]?.logoUrl).toBe("https://cdn.example.test/anme.webp");
    } finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_BACKEND_URL;
      else process.env.NEXT_PUBLIC_BACKEND_URL = previous;
      globalThis.fetch = original;
    }
    const calls = fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls[0]![0]).toBe("http://backend.test/api/public/contact-reports");
    expect(calls[0]![1].method).toBe("POST");
    expect(calls[0]![1].headers as Record<string, string>).not.toHaveProperty("Authorization");
    expect(JSON.parse(String(calls[0]![1].body))).toMatchObject({ category: "bug", message: "The till froze" });
    expect(calls[1]![0]).toBe("http://backend.test/api/auth/staff/login");
    expect(JSON.parse(String(calls[1]![1].body))).toEqual({ tenantSlug: " anme-trading ", pin: "1234" });
    expect(calls[1]![1].headers as Record<string, string>).not.toHaveProperty("Authorization");
    expect(calls[2]![0]).toBe("http://backend.test/api/public/tenants");
    expect(calls[2]![1].headers as Record<string, string>).not.toHaveProperty("Authorization");
  });
});

describe("offline cache", () => {
  const schema = z.object({ name: z.string() });

  it("round-trips a validated entry under the cache prefix", () => {
    const storage = createMemoryCacheStorage();
    const savedAt = new Date("2026-12-31T08:00:00.000Z");
    const entry = writeCached(["partners", "detail", "anme"], { name: "ANME" }, storage, () => savedAt);
    expect(entry).toEqual({ data: { name: "ANME" }, savedAt: "2026-12-31T08:00:00.000Z" });
    expect(cacheKeyFor(["partners", "detail", "anme"])).toBe(`${CACHE_PREFIX}["partners","detail","anme"]`);
    expect(readCached(schema, ["partners", "detail", "anme"], storage)).toEqual(entry);
  });

  it("treats corrupt JSON or a shape mismatch as no cache", () => {
    const storage = createMemoryCacheStorage();
    const key = cacheKeyFor(["k"]);
    storage.setItem(key, "{not json");
    expect(readCached(schema, ["k"], storage)).toBeNull();
    storage.setItem(key, JSON.stringify({ data: { name: 42 }, savedAt: "2026-12-31T08:00:00.000Z" }));
    expect(readCached(schema, ["k"], storage)).toBeNull();
    storage.setItem(key, JSON.stringify({ data: { name: "ok" } }));
    expect(readCached(schema, ["k"], storage)?.savedAt).toBe(new Date(0).toISOString());
  });

  it("returns null / 0 when storage is unavailable", () => {
    expect(readCached(schema, ["k"], null)).toBeNull();
    expect(writeCached(["k"], { name: "x" }, null)).toBeNull();
    expect(clearApiCache(null)).toBe(0);
  });

  it("clearApiCache removes only API cache entries and leaves the session alone", () => {
    const storage = createMemoryCacheStorage();
    writeCached(["a"], { name: "a" }, storage);
    writeCached(["b"], { name: "b" }, storage);
    storage.setItem("ntangopos.session.v1", "keep-me");
    storage.setItem("ntangopos.till.v1", "keep-me-too");
    expect(clearApiCache(storage)).toBe(2);
    expect(storage.getItem("ntangopos.session.v1")).toBe("keep-me");
    expect(storage.getItem("ntangopos.till.v1")).toBe("keep-me-too");
    expect(readCached(schema, ["a"], storage)).toBeNull();
  });
});

describe("errors helpers", () => {
  it("toApiError wraps plain errors and passes ApiErrors through", () => {
    const original = new ApiError({ code: "X", message: "Already shaped" });
    expect(toApiError(original)).toBe(original);
    expect(toApiError(new Error("boom"))).toMatchObject({ message: "boom", code: "UNKNOWN" });
    expect(toApiError("nope")).toMatchObject({ message: "Something went wrong." });
    expect(apiErrorMessage(new Error("Readable"), "fallback")).toBe("Readable");
    expect(apiErrorMessage(null, "fallback")).toBe("fallback");
  });
});
