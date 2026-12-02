import { describe, it, expect, mock, afterEach } from "bun:test";
import { fetchWithTimeout, DEFAULT_FETCH_TIMEOUT_MS } from "../../src/shared/http";

describe("HTTP Helper (fetchWithTimeout)", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("should export a sensible default timeout between 15s and 30s", () => {
    expect(DEFAULT_FETCH_TIMEOUT_MS).toBeGreaterThanOrEqual(15000);
    expect(DEFAULT_FETCH_TIMEOUT_MS).toBeLessThanOrEqual(30000);
  });

  it("should attach an AbortSignal and preserve request init options", async () => {
    let capturedInit: RequestInit | undefined;

    globalThis.fetch = mock(async (_input: any, init?: RequestInit) => {
      capturedInit = init;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as any;

    const res = await fetchWithTimeout("https://api.example.com/test", {
      method: "POST",
      headers: { Authorization: "Bearer token" },
      body: JSON.stringify({ hello: "world" }),
    });

    expect(res.status).toBe(200);
    expect(capturedInit?.method).toBe("POST");
    expect(capturedInit?.signal).toBeDefined();
    expect(capturedInit?.signal?.aborted).toBe(false);
  });

  it("should abort request when timeout is exceeded", async () => {
    globalThis.fetch = mock(async (_input: any, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(init.signal?.reason || new Error("Aborted"));
        });
      });
    }) as any;

    await expect(
      fetchWithTimeout("https://slow.example.com/hang", {}, 25)
    ).rejects.toThrow();
  });
});
