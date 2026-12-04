/**
 * Tests for src/sources/portfolio.ts
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/fetcher.js", () => ({ fetchJSON: vi.fn() }));
vi.mock("../../lib/cache.js", () => ({
    cache: { wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()) },
}));

import { fetchJSON } from "../../lib/fetcher.js";
import {
    valuePortfolio,
    correlationMatrix,
    volatilityMetrics,
    diversificationScore,
} from "../portfolio.js";

const mockFetch = fetchJSON as ReturnType<typeof vi.fn>;

describe("portfolio source adapter", () => {
    beforeEach(() => { mockFetch.mockReset(); });

    describe("valuePortfolio", () => {
        it("returns portfolio valuation", async () => {
            mockFetch.mockResolvedValue({
                bitcoin: { usd: 60000, usd_24h_change: 2.5 },
                ethereum: { usd: 3000 },
            });
            const result = await valuePortfolio(
                [{ id: "ethereum", amount: 10 }, { id: "bitcoin", amount: 1 }],
                "usd",
            );
            expect(result.totalValue).toBe(90000);
            expect(result.vsCurrency).toBe("usd");
            expect(result.holdings).toEqual([
                { id: "bitcoin", amount: 1, price: 60000, value: 60000, change24h: 2.5, allocationPct: (60000 / 90000) * 100 },
                { id: "ethereum", amount: 10, price: 3000, value: 30000, change24h: null, allocationPct: (30000 / 90000) * 100 },
            ]);
            expect(new Date(result.timestamp).toISOString()).toBe(result.timestamp);
            const url = String(mockFetch.mock.calls[0][0]);
            expect(url).toContain("/simple/price?");
            expect(url).toContain("ids=ethereum%2Cbitcoin");
            expect(url).toContain("vs_currencies=usd");
        });

        it("handles error", async () => {
            mockFetch.mockRejectedValue(new Error("fail"));
            await expect(
                valuePortfolio([{ id: "bitcoin", amount: 1 }], "usd"),
            ).rejects.toThrow("fail");
        });
    });

    describe("correlationMatrix", () => {
        it("returns correlation data", async () => {
            mockFetch.mockImplementation(async (url: string) => {
                if (url.includes("/coins/bitcoin/")) {
                    return { prices: [[1, 100], [2, 110], [3, 99], [4, 120]] };
                }
                return { prices: [[1, 50], [2, 55], [3, 49.5], [4, 60]] };
            });
            const result = await correlationMatrix(["bitcoin", "ethereum"], 30, "usd");
            expect(result.ids).toEqual(["bitcoin", "ethereum"]);
            expect(result.labels).toEqual(["bitcoin", "ethereum"]);
            expect(result.days).toBe(30);
            expect(result.vsCurrency).toBe("usd");
            expect(result.matrix[0][0]).toBe(1);
            expect(result.matrix[1][1]).toBe(1);
            expect(result.matrix[0][1]).toBe(1);
            expect(result.matrix[1][0]).toBe(1);
            expect(String(mockFetch.mock.calls[0][0])).toContain("/coins/bitcoin/market_chart?vs_currency=usd&days=30");
        });
    });

    describe("volatilityMetrics", () => {
        it("returns volatility data", async () => {
            mockFetch.mockResolvedValue({
                prices: [[1, 100], [2, 110], [3, 99]],
            });
            const result = await volatilityMetrics("bitcoin", 30, "usd");
            expect(result.id).toBe("bitcoin");
            expect(result.currentPrice).toBe(99);
            expect(result.dailyReturns).toHaveLength(2);
            expect(result.dailyReturns[0]).toBeCloseTo(0.1, 10);
            expect(result.dailyReturns[1]).toBeCloseTo(-0.1, 10);
            expect(result.meanDailyReturn).toBe(0);
            expect(result.maxDrawdown).toBe(0.1);
            expect(result.maxDrawdownPeak).toBe(110);
            expect(result.maxDrawdownTrough).toBe(99);
            expect(result.annualizedVolatility).toBeGreaterThan(0);
        });

        it("returns a zeroed result when there are fewer than two prices", async () => {
            mockFetch.mockResolvedValue({ prices: [[1, 100]] });
            const result = await volatilityMetrics("bitcoin", 30, "usd");
            expect(result.currentPrice).toBe(100);
            expect(result.dailyReturns).toEqual([]);
            expect(result.annualizedVolatility).toBe(0);
            expect(result.maxDrawdown).toBe(0);
        });
    });

    describe("diversificationScore", () => {
        it("returns diversification data", async () => {
            mockFetch.mockImplementation(async (url: string) => {
                if (url.includes("/simple/price")) {
                    return { bitcoin: { usd: 60000 }, ethereum: { usd: 3000 } };
                }
                if (url.includes("/coins/bitcoin?")) {
                    return { categories: ["Store of Value", "Layer 1"] };
                }
                return { categories: ["Smart Contract Platform"] };
            });
            const result = await diversificationScore([
                { id: "bitcoin", amount: 1 },
                { id: "ethereum", amount: 10 },
            ]);
            expect(result.holdingCount).toBe(2);
            expect(result.topConcentration).toEqual({ id: "bitcoin", weight: 0.6667 });
            expect(result.hhi).toBe(0.555556);
            expect(result.normalizedHHI).toBe(0.111111);
            expect(result.diversificationScore).toBe(88.89);
            expect(result.uniqueCategories).toBe(3);
            expect(result.categoryBreakdown["store of value"].count).toBe(1);
            expect(result.categoryBreakdown["store of value"].weight).toBeCloseTo(1 / 3, 10);
            expect(result.categoryBreakdown["smart contract platform"].weight).toBeCloseTo(1 / 3, 10);
        });

        it("treats holdings whose detail lookup fails as uncategorized", async () => {
            mockFetch.mockImplementation(async (url: string) => {
                if (url.includes("/simple/price")) {
                    return { bitcoin: { usd: 100 } };
                }
                throw new Error("detail unavailable");
            });
            const result = await diversificationScore([{ id: "bitcoin", amount: 1 }]);
            expect(result.uniqueCategories).toBe(1);
            expect(result.categoryBreakdown).toEqual({ uncategorized: { count: 1, weight: 1 } });
            expect(result.normalizedHHI).toBe(1);
        });
    });
});
