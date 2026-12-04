/**
 * Tests for src/sources/evm.ts
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/fetcher.js", () => ({ fetchJSON: vi.fn() }));
vi.mock("../../lib/bq-ingest.js", () => ({ ingestGasPrices: vi.fn() }));
vi.mock("../../lib/cache.js", () => ({
    cache: { wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()) },
}));

import { fetchJSON } from "../../lib/fetcher.js";
import { getGasOracle, getMultiChainGas, getEthGasOracle, getEthSupply, getEthPrice } from "../evm.js";

const mockFetch = fetchJSON as ReturnType<typeof vi.fn>;

describe("evm source adapter", () => {
    beforeEach(() => {
        mockFetch.mockReset();
        vi.stubEnv("ETHERSCAN_API_KEY", "test-key");
        vi.stubEnv("OWLRACLE_API_KEY", "");
    });
    afterEach(() => { vi.unstubAllEnvs(); });

    describe("getGasOracle", () => {
        it("returns gas oracle data from the Owlracle chain slug", async () => {
            const payload = { speeds: [{ acceptance: 0.6, gasPrice: 10, estimatedFee: 0.5 }], timestamp: 1700000000 };
            mockFetch.mockResolvedValue(payload);
            const result = await getGasOracle("polygon");
            expect(mockFetch).toHaveBeenCalledWith("https://api.owlracle.info/v4/poly/gas");
            expect(result).toEqual(payload);
        });

        it("falls back to the ethereum slug for unknown chains", async () => {
            mockFetch.mockResolvedValue({ speeds: [], timestamp: 1 });
            await getGasOracle("unknown-chain");
            expect(mockFetch).toHaveBeenCalledWith("https://api.owlracle.info/v4/eth/gas");
        });

        it("handles error", async () => {
            mockFetch.mockRejectedValue(new Error("fail"));
            await expect(getGasOracle("ethereum")).rejects.toThrow("fail");
        });
    });

    describe("getMultiChainGas", () => {
        it("returns low, average and high gwei per chain and skips failed chains", async () => {
            mockFetch.mockImplementation(async (url: string) => {
                if (url.includes("/v4/eth/gas")) {
                    return {
                        speeds: [
                            { acceptance: 0.35, gasPrice: 10, estimatedFee: 0.1 },
                            { acceptance: 0.6, gasPrice: 15, estimatedFee: 0.2 },
                            { acceptance: 0.9, gasPrice: 20, estimatedFee: 0.3 },
                            { acceptance: 1, gasPrice: 30, estimatedFee: 0.4 },
                        ],
                        timestamp: 1700000000,
                    };
                }
                throw new Error("down");
            });
            const result = await getMultiChainGas();
            expect(result).toEqual([{ chain: "ethereum", low: 10, average: 15, high: 30, unit: "gwei" }]);
        });
    });

    describe("getEthGasOracle", () => {
        it("returns ETH gas oracle from Etherscan with the API key", async () => {
            const payload = { result: { SafeGasPrice: "10", ProposeGasPrice: "15", FastGasPrice: "20" } };
            mockFetch.mockResolvedValue(payload);
            const result = await getEthGasOracle();
            expect(mockFetch).toHaveBeenCalledWith(
                "https://api.etherscan.io/api?module=gastracker&action=gasoracle&apikey=test-key",
            );
            expect(result).toEqual(payload);
        });

        it("rejects when ETHERSCAN_API_KEY is not set", async () => {
            vi.stubEnv("ETHERSCAN_API_KEY", "");
            await expect(getEthGasOracle()).rejects.toThrow("ETHERSCAN_API_KEY not set");
            expect(mockFetch).not.toHaveBeenCalled();
        });
    });

    describe("getEthSupply", () => {
        it("returns ETH supply", async () => {
            const payload = { result: "120000000000000000000000000" };
            mockFetch.mockResolvedValue(payload);
            const result = await getEthSupply();
            expect(mockFetch).toHaveBeenCalledWith(
                "https://api.etherscan.io/api?module=stats&action=ethsupply&apikey=test-key",
            );
            expect(result).toEqual(payload);
        });
    });

    describe("getEthPrice", () => {
        it("returns ETH price", async () => {
            const payload = { result: { ethusd: "3600", ethbtc: "0.06" } };
            mockFetch.mockResolvedValue(payload);
            const result = await getEthPrice();
            expect(mockFetch).toHaveBeenCalledWith(
                "https://api.etherscan.io/api?module=stats&action=ethprice&apikey=test-key",
            );
            expect(result).toEqual(payload);
        });
    });
});
