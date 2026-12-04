/**
 * Tests for src/sources/etf.ts
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/fetcher.js", () => ({ fetchJSON: vi.fn() }));
vi.mock("../../lib/cache.js", () => ({
    cache: { wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()) },
}));

import { fetchJSON } from "../../lib/fetcher.js";
import { BTC_ETFS, ETH_ETFS, getBTCETFs, getETHETFs, getETFOverview, getETFPremiums, getTickers } from "../etf.js";

const mockFetch = fetchJSON as ReturnType<typeof vi.fn>;

function chart(symbol: string, price: number, previousClose: number) {
    return {
        chart: {
            result: [{
                meta: {
                    symbol,
                    regularMarketPrice: price,
                    previousClose,
                    currency: "USD",
                    exchangeName: "NGM",
                    regularMarketTime: 1700000000,
                    regularMarketVolume: 1000,
                },
            }],
        },
    };
}

describe("etf source adapter", () => {
    beforeEach(() => { mockFetch.mockReset(); });

    describe("getBTCETFs", () => {
        it("returns BTC ETF data", async () => {
            mockFetch.mockResolvedValue(chart("IBIT", 55, 50));
            const result = await getBTCETFs();
            expect(result).toHaveLength(BTC_ETFS.length);
            expect(result[0]).toEqual({
                symbol: "IBIT",
                name: "iShares Bitcoin Trust",
                issuer: "BlackRock",
                asset: "BTC",
                price: 55,
                previousClose: 50,
                change: 5,
                changePercent: 10,
                volume: 1000,
                exchange: "NGM",
                timestamp: new Date(1700000000 * 1000).toISOString(),
            });
            expect(mockFetch.mock.calls[0][0]).toBe(
                "https://query1.finance.yahoo.com/v8/finance/chart/IBIT?range=1d&interval=1d&includePrePost=false",
            );
        });

        it("degrades to null quotes when the upstream request fails", async () => {
            mockFetch.mockRejectedValue(new Error("fail"));
            const result = await getBTCETFs();
            expect(result).toHaveLength(BTC_ETFS.length);
            for (const quote of result) {
                expect(quote.price).toBeNull();
                expect(quote.previousClose).toBeNull();
                expect(quote.change).toBeNull();
                expect(quote.changePercent).toBeNull();
                expect(quote.volume).toBeNull();
                expect(quote.exchange).toBeNull();
                expect(quote.timestamp).toBeNull();
            }
            expect(result.map((q) => q.symbol)).toEqual(BTC_ETFS.map((t) => t.symbol));
        });
    });

    describe("getETHETFs", () => {
        it("returns ETH ETF data", async () => {
            mockFetch.mockResolvedValue(chart("ETHA", 30, 40));
            const result = await getETHETFs();
            expect(result).toHaveLength(ETH_ETFS.length);
            expect(result[0].symbol).toBe("ETHA");
            expect(result[0].asset).toBe("ETH");
            expect(result[0].price).toBe(30);
            expect(result[0].change).toBe(-10);
            expect(result[0].changePercent).toBe(-25);
        });
    });

    describe("getETFOverview", () => {
        it("returns ETF overview", async () => {
            mockFetch.mockResolvedValue(chart("IBIT", 50, 49));
            const result = await getETFOverview();
            expect(result.btc).toHaveLength(BTC_ETFS.length);
            expect(result.eth).toHaveLength(ETH_ETFS.length);
            expect(result.btcTotalVolume).toBe(1000 * BTC_ETFS.length);
            expect(result.ethTotalVolume).toBe(1000 * ETH_ETFS.length);
            expect(new Date(result.timestamp).toISOString()).toBe(result.timestamp);
        });
    });

    describe("getETFPremiums", () => {
        it("returns ETF premiums", async () => {
            mockFetch.mockResolvedValue(chart("GBTC", 48, 40));
            const result = await getETFPremiums();
            expect(result.btc).toHaveLength(BTC_ETFS.length);
            expect(result.eth).toHaveLength(ETH_ETFS.length);
            expect(result.btc[0]).toEqual({
                symbol: "IBIT",
                name: "iShares Bitcoin Trust",
                price: 48,
                spot: 48,
                premiumPct: 20,
            });
        });
    });

    describe("getTickers", () => {
        it("returns ticker list", async () => {
            const result = await getTickers();
            expect(result).toHaveLength(BTC_ETFS.length + ETH_ETFS.length);
            expect(result.map((t) => t.symbol)).toEqual([...BTC_ETFS, ...ETH_ETFS].map((t) => t.symbol));
        });
    });
});
