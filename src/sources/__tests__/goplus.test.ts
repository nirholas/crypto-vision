/**
 * Tests for src/sources/goplus.ts
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/fetcher.js", () => ({ fetchJSON: vi.fn() }));
vi.mock("../../lib/cache.js", () => ({
    cache: { wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()) },
}));

import { fetchJSON } from "../../lib/fetcher.js";
import { getTokenSecurity, getAddressSecurity, getSupportedChains, getDappSecurity } from "../goplus.js";

const mockFetch = fetchJSON as ReturnType<typeof vi.fn>;

describe("goplus source adapter", () => {
    beforeEach(() => { mockFetch.mockReset(); });

    describe("getTokenSecurity", () => {
        it("returns token security data", async () => {
            const payload = { code: 1, result: { "0xabc": { is_honeypot: "0" } } };
            mockFetch.mockResolvedValue(payload);
            const result = await getTokenSecurity(1, ["0xABC"]);
            expect(mockFetch).toHaveBeenCalledWith(
                "https://api.gopluslabs.io/api/v1/token_security/1?contract_addresses=0xabc",
            );
            expect(result).toEqual(payload);
        });

        it("handles error", async () => {
            mockFetch.mockRejectedValue(new Error("fail"));
            await expect(getTokenSecurity(1, ["0x123"])).rejects.toThrow("fail");
        });
    });

    describe("getAddressSecurity", () => {
        it("returns address security data", async () => {
            const payload = { code: 1, result: { cybercrime: "0" } };
            mockFetch.mockResolvedValue(payload);
            const result = await getAddressSecurity(1, "0x123");
            expect(mockFetch).toHaveBeenCalledWith(
                "https://api.gopluslabs.io/api/v1/address_security/0x123?chain_id=1",
            );
            expect(result).toEqual(payload);
        });
    });

    describe("getSupportedChains", () => {
        it("returns supported chains", async () => {
            const payload = { code: 1, result: [{ id: "1", name: "Ethereum" }] };
            mockFetch.mockResolvedValue(payload);
            const result = await getSupportedChains();
            expect(mockFetch).toHaveBeenCalledWith("https://api.gopluslabs.io/api/v1/supported_chains");
            expect(result).toEqual(payload);
        });
    });

    describe("getDappSecurity", () => {
        it("returns dapp security data", async () => {
            const payload = { code: 1, result: { phishing_site: "0" } };
            mockFetch.mockResolvedValue(payload);
            const result = await getDappSecurity("https://app.uniswap.org");
            expect(mockFetch).toHaveBeenCalledWith(
                "https://api.gopluslabs.io/api/v1/dapp_security?url=https%3A%2F%2Fapp.uniswap.org",
            );
            expect(result).toEqual(payload);
        });
    });
});
