/**
 * Tests for src/sources/geckoterminal.ts
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/fetcher.js", () => ({ fetchJSON: vi.fn() }));
vi.mock("../../lib/cache.js", () => ({
    cache: { wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()) },
}));

vi.mock("../../lib/bq-ingest.js", () => ({ ingestDexPairs: vi.fn() }));

import { fetchJSON } from "../../lib/fetcher.js";
import { ingestDexPairs } from "../../lib/bq-ingest.js";
import { getNetworks, getTrendingPools, getNewPools, getTokenInfo, searchPools, getTopPools } from "../geckoterminal.js";

const mockFetch = fetchJSON as ReturnType<typeof vi.fn>;

describe("geckoterminal source adapter", () => {
    beforeEach(() => { mockFetch.mockReset(); vi.mocked(ingestDexPairs).mockReset(); });

    describe("getNetworks", () => {
        it("returns supported networks", async () => {
            mockFetch.mockResolvedValue({ data: [{ id: "eth", attributes: { name: "Ethereum" } }] });
            const result = await getNetworks();
            expect(result).toBeDefined();
        });

        it("handles error", async () => {
            mockFetch.mockRejectedValue(new Error("fail"));
            await expect(getNetworks()).rejects.toThrow();
        });
    });

    describe("getTrendingPools", () => {
        it("returns trending pools", async () => {
            mockFetch.mockResolvedValue({ data: [{ id: "pool1", attributes: { name: "WETH/USDC" } }] });
            const result = await getTrendingPools("eth");
            expect(result).toBeDefined();
        });
    });

    describe("getNewPools", () => {
        it("returns new pools", async () => {
            mockFetch.mockResolvedValue({ data: [{ id: "pool2" }] });
            const result = await getNewPools("eth");
            expect(result).toBeDefined();
        });
    });

    describe("getTokenInfo", () => {
        it("returns token info", async () => {
            mockFetch.mockResolvedValue({ data: { id: "token1", attributes: { name: "WETH" } } });
            const result = await getTokenInfo("eth", "0x123");
            expect(result).toBeDefined();
        });
    });

    describe("searchPools", () => {
        it("returns search results", async () => {
            mockFetch.mockResolvedValue({ data: [{ id: "pool3" }] });
            const result = await searchPools("WETH");
            expect(result).toBeDefined();
        });
    });

    describe("getTopPools", () => {
        it("returns top pools", async () => {
            const body = {
                data: [{
                    id: "eth_0xpool",
                    attributes: {
                        name: "WETH / USDC",
                        address: "0xpool",
                        base_token_price_usd: "3000.5",
                        reserve_in_usd: "1500000",
                        volume_usd: { h1: "10", h24: "250000" },
                    },
                }],
            };
            mockFetch.mockResolvedValue(body);
            const result = await getTopPools("eth");
            expect(result).toEqual(body);
            expect(mockFetch.mock.calls[0][0]).toBe(
                "https://api.geckoterminal.com/api/v2/networks/eth/pools?page=1&sort=h24_volume_usd_liquidity_desc",
            );
            expect(ingestDexPairs).toHaveBeenCalledWith(
                [{
                    pairAddress: "0xpool",
                    chainId: "eth",
                    priceUsd: "3000.5",
                    volume: { h24: 250000 },
                    liquidity: { usd: 1500000 },
                }],
                "geckoterminal",
            );
        });
    });
});
