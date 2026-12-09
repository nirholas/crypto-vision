import { afterEach, describe, expect, it, vi } from "vitest";
import { FetchError, fetchJSON } from "../fetcher.js";

function response(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

describe("fetchJSON", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the parsed body on success", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response(200, { ok: true })));
    await expect(fetchJSON("https://ok.fetcher.test/data")).resolves.toEqual({ ok: true });
  });

  it("retries after a 429 and returns the later success", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(429, {}, { "Retry-After": "0" }))
      .mockResolvedValueOnce(response(200, { value: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchJSON("https://retry.fetcher.test/data")).resolves.toEqual({ value: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects with a 429 FetchError when every attempt is rate limited", async () => {
    const fetchMock = vi.fn(async () => response(429, {}, { "Retry-After": "0" }));
    vi.stubGlobal("fetch", fetchMock);

    const err = await fetchJSON("https://limited.fetcher.test/data", { retries: 2 }).catch((e: unknown) => e);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(err).toBeInstanceOf(FetchError);
    expect((err as FetchError).status).toBe(429);
    expect((err as FetchError).source).toBe("limited.fetcher.test");
  });
});
