/**
 * Tests for src/sources/macro.ts
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/fetcher.js", () => ({ fetchJSON: vi.fn() }));
vi.mock("../../lib/cache.js", () => ({
    cache: { wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()) },
}));

import { fetchJSON } from "../../lib/fetcher.js";
import { getStockIndices, getCommodities, getBondYields, getVolatility, getDXY, getMacroOverview, getQuote } from "../macro.js";

const mockFetch = fetchJSON as ReturnType<typeof vi.fn>;

function yahooChart(symbol: string, shortName: string, closes: number[], price: number) {
    return {
        chart: {
            result: [{
                meta: {
                    symbol,
                    shortName,
                    regularMarketPrice: price,
                    regularMarketDayHigh: price + 5,
                    regularMarketDayLow: price - 5,
                    regularMarketVolume: 1234,
                },
                timestamp: closes.map((_, i) => 1700000000 + i * 86400),
                indicators: { quote: [{ close: closes, high: closes, low: closes, volume: closes.map(() => 99) }] },
            }],
        },
    };
}

describe("macro source adapter", () => {
    beforeEach(() => { mockFetch.mockReset(); });

    describe("getStockIndices", () => {
        it("returns stock indices", async () => {
            mockFetch.mockResolvedValue(yahooChart("^GSPC", "S&P 500", [4900, 5000], 5000));
            const result = await getStockIndices();
            expect(result.map((q) => q.symbol)).toEqual(["^GSPC", "^IXIC", "^DJI", "^RUT"]);
            expect(result.map((q) => q.name)).toEqual([
                "S&P 500",
                "NASDAQ Composite",
                "Dow Jones Industrial Average",
                "Russell 2000",
            ]);
            expect(result[0]).toMatchObject({
                price: 5000,
                previousClose: 4900,
                change: 100,
                changePercent: 2.04,
                dayHigh: 5005,
                dayLow: 4995,
                volume: 1234,
                timestamp: (1700000000 + 86400) * 1000,
            });
            expect(mockFetch.mock.calls[0][0]).toBe(
                "https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?interval=1d&range=5d",
            );
        });

        it("returns an empty list when every upstream request fails", async () => {
            mockFetch.mockRejectedValue(new Error("fail"));
            expect(await getStockIndices()).toEqual([]);
        });

        it("skips symbols whose upstream request fails", async () => {
            mockFetch
                .mockResolvedValueOnce(yahooChart("^GSPC", "S&P 500", [4900, 5000], 5000))
                .mockRejectedValueOnce(new Error("fail"))
                .mockResolvedValueOnce(yahooChart("^DJI", "Dow", [38000, 38100], 38100))
                .mockResolvedValueOnce({ chart: { result: null } });
            const result = await getStockIndices();
            expect(result.map((q) => q.symbol)).toEqual(["^GSPC", "^DJI"]);
        });
    });

    describe("getCommodities", () => {
        it("returns commodity data", async () => {
            mockFetch.mockResolvedValue(yahooChart("GC=F", "Gold", [1990, 2000], 2000));
            const result = await getCommodities();
            expect(result.map((q) => q.symbol)).toEqual(["GC=F", "SI=F", "CL=F", "NG=F"]);
            expect(result[0].name).toBe("Gold Futures");
            expect(result[0].price).toBe(2000);
        });
    });

    describe("getBondYields", () => {
        it("returns bond yields", async () => {
            mockFetch.mockResolvedValue(yahooChart("^TNX", "10Y", [4.4, 4.5], 4.5));
            const result = await getBondYields();
            expect(result.map((q) => q.symbol)).toEqual(["^TNX", "^TYX", "^FVX", "^IRX"]);
            expect(result[0].name).toBe("10-Year Treasury Yield");
            expect(result[0].price).toBe(4.5);
        });
    });

    describe("getVolatility", () => {
        it("returns VIX data", async () => {
            mockFetch.mockResolvedValue(yahooChart("^VIX", "VIX", [17, 18], 18));
            const result = await getVolatility();
            expect(result).toMatchObject({ symbol: "^VIX", name: "VIX", price: 18, previousClose: 17, change: 1 });
        });
    });

    describe("getDXY", () => {
        it("returns dollar index", async () => {
            mockFetch.mockResolvedValue(yahooChart("DX-Y.NYB", "DXY", [103, 104], 104));
            const result = await getDXY();
            expect(result).toMatchObject({ symbol: "DX-Y.NYB", price: 104, previousClose: 103, change: 1 });
        });
    });

    describe("getMacroOverview", () => {
        it("returns macro overview", async () => {
            mockFetch.mockResolvedValue(yahooChart("^GSPC", "S&P 500", [4900, 5000], 5000));
            const result = await getMacroOverview();
            expect(result.indices).toHaveLength(4);
            expect(result.commodities).toHaveLength(4);
            expect(result.bonds).toHaveLength(4);
            expect(result.crypto.map((q) => q.symbol)).toEqual(["BTC-USD", "ETH-USD", "SOL-USD"]);
            expect(result.volatility?.symbol).toBe("^VIX");
            expect(result.dxy?.symbol).toBe("DX-Y.NYB");
            expect(new Date(result.timestamp).toISOString()).toBe(result.timestamp);
        });
    });

    describe("getQuote", () => {
        it("returns quote for symbol", async () => {
            mockFetch.mockResolvedValue(yahooChart("AAPL", "Apple", [175, 180], 180));
            const result = await getQuote("AAPL");
            expect(result).toMatchObject({ symbol: "AAPL", name: "Apple", price: 180, previousClose: 175, change: 5 });
            expect(mockFetch.mock.calls[0][0]).toBe(
                "https://query1.finance.yahoo.com/v8/finance/chart/AAPL?interval=1d&range=5d",
            );
        });

        it("returns null when the upstream request fails", async () => {
            mockFetch.mockRejectedValue(new Error("fail"));
            expect(await getQuote("AAPL")).toBeNull();
        });
    });
});
