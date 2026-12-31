import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/errors";
import {
  MAX_CONNECT_RETRIES,
  connectionLabel,
  connectionReducer,
  emitConnectionEvent,
  initialConnectionState,
  isConnectionDegraded,
  shouldRetryApi,
  subscribeConnectionEvents,
  type ConnectionEvent,
  type ConnectionState,
} from "@/api/connection";

function run(events: ConnectionEvent[], start: ConnectionState = initialConnectionState): ConnectionState {
  return events.reduce(connectionReducer, start);
}

describe("connection retry policy", () => {
  it("retries a connection failure exactly 3 times, then stops", () => {
    expect(MAX_CONNECT_RETRIES).toBe(3);
    const offline = new ApiError({ code: "NETWORK", message: "No network", kind: "offline" });
    // failureCount 0 = the first failed attempt → retries 1, 2 and 3 are scheduled.
    expect(shouldRetryApi(0, offline)).toBe(true);
    expect(shouldRetryApi(1, offline)).toBe(true);
    expect(shouldRetryApi(2, offline)).toBe(true);
    expect(shouldRetryApi(3, offline)).toBe(false);
    expect(shouldRetryApi(4, offline)).toBe(false);
  });

  it("never retries errors where the server answered", () => {
    const validation = new ApiError({ code: "VALIDATION_ERROR", message: "Bad input", status: 422, kind: "validation" });
    const server = new ApiError({ code: "INTERNAL", message: "Oops", status: 500, kind: "server" });
    const invalid = new ApiError({ code: "INVALID_RESPONSE", message: "Bad shape", status: 200, kind: "invalid_response" });
    expect(shouldRetryApi(0, validation)).toBe(false);
    expect(shouldRetryApi(0, server)).toBe(false);
    expect(shouldRetryApi(0, invalid)).toBe(false);
    expect(shouldRetryApi(0, new Error("random"))).toBe(false);
  });
});

describe("connectionReducer", () => {
  it("starts online with a budget of 3 retries", () => {
    expect(initialConnectionState).toMatchObject({ phase: "online", attempts: 0, maxRetries: 3, lastError: null });
    expect(isConnectionDegraded(initialConnectionState)).toBe(false);
  });

  it("online -> reconnecting (attempts 1..3) -> offline after the last retry fails", () => {
    const retrying = run([
      { type: "request_retrying", attempt: 1, message: "No network" },
      { type: "request_retrying", attempt: 2, message: "No network" },
      { type: "request_retrying", attempt: 3, message: "No network" },
    ]);
    expect(retrying.phase).toBe("reconnecting");
    expect(retrying.attempts).toBe(3);
    expect(retrying.lastError).toBe("No network");
    expect(isConnectionDegraded(retrying)).toBe(true);

    const failed = run([{ type: "request_failed", offline: true, message: "Still offline" }], retrying);
    expect(failed.phase).toBe("offline");
    expect(failed.attempts).toBe(3);
    expect(failed.lastError).toBe("Still offline");
  });

  it("clamps retry attempts to the 3-retry budget", () => {
    const tooMany = run([{ type: "request_retrying", attempt: 9 }]);
    expect(tooMany.attempts).toBe(3);
    const zero = run([{ type: "request_retrying", attempt: 0 }]);
    expect(zero.attempts).toBe(1);
  });

  it("keeps an offline state offline while late retry events arrive", () => {
    const offline = run([{ type: "browser_offline" }]);
    expect(offline).toMatchObject({ phase: "offline", attempts: 3 });
    const still = connectionReducer(offline, { type: "request_retrying", attempt: 2 });
    expect(still.phase).toBe("offline");
    expect(still.attempts).toBe(2);
  });

  it("a non-network failure leaves the connection state untouched", () => {
    const state = run([{ type: "request_retrying", attempt: 1 }]);
    expect(connectionReducer(state, { type: "request_failed", offline: false })).toBe(state);
  });

  it("a successful request brings the app back online and records when", () => {
    const reconnecting = run([{ type: "request_retrying", attempt: 2, message: "No network" }]);
    const online = connectionReducer(reconnecting, { type: "request_succeeded", at: "2026-12-31T09:00:00.000Z" });
    expect(online).toMatchObject({ phase: "online", attempts: 0, lastError: null, lastOnlineAt: "2026-12-31T09:00:00.000Z" });
    // A second success while already online keeps the same object.
    expect(connectionReducer(online, { type: "request_succeeded" })).toBe(online);
  });

  it("browser online/offline events move between offline and reconnecting", () => {
    const offline = run([{ type: "browser_offline" }]);
    expect(offline).toMatchObject({ phase: "offline", attempts: 3, lastError: "This device is offline." });
    const reconnecting = run([{ type: "browser_online" }], offline);
    expect(reconnecting).toMatchObject({ phase: "reconnecting", attempts: 0, lastError: null });
    // browser_online while online is a no-op
    expect(connectionReducer(initialConnectionState, { type: "browser_online" })).toBe(initialConnectionState);
  });

  it("manual retry always starts a fresh reconnecting cycle and reset restores the initial state", () => {
    const offline = run([{ type: "request_failed", offline: true, message: "down" }]);
    const retrying = connectionReducer(offline, { type: "manual_retry" });
    expect(retrying).toMatchObject({ phase: "reconnecting", attempts: 0, lastError: null });
    expect(connectionReducer(retrying, { type: "reset" })).toEqual(initialConnectionState);
  });
});

describe("connectionLabel", () => {
  it("reads naturally in every phase", () => {
    expect(connectionLabel({ phase: "online", attempts: 0, maxRetries: 3 })).toBe("Online");
    expect(connectionLabel({ phase: "reconnecting", attempts: 0, maxRetries: 3 })).toBe("Reconnecting…");
    expect(connectionLabel({ phase: "reconnecting", attempts: 2, maxRetries: 3 })).toBe("Reconnecting… retry 2 of 3");
    expect(connectionLabel({ phase: "offline", attempts: 3, maxRetries: 3 })).toBe("Offline");
  });
});

describe("connection event bus", () => {
  it("delivers events to subscribers until they unsubscribe", () => {
    const seen: ConnectionEvent[] = [];
    const unsubscribe = subscribeConnectionEvents((event) => seen.push(event));
    emitConnectionEvent({ type: "manual_retry" });
    unsubscribe();
    emitConnectionEvent({ type: "reset" });
    expect(seen).toEqual([{ type: "manual_retry" }]);
  });
});
