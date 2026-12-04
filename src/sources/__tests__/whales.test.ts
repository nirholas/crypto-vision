/**
 * Tests for src/sources/whales.ts
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/fetcher.js", () => ({ fetchJSON: vi.fn() }));
vi.mock("../../lib/cache.js", () => ({
  cache: { wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()) },
}));

import { fetchJSON } from "../../lib/fetcher.js";
import {
  getChainStats,
  getLatestBTCTransactions,
  getAddressInfo,
  getBTCMempool,
  getBTCChart,
  getETHRichList,
  getTokenTopHolders,
  getRecentLargeETHTransfers,
  getWhaleOverview,
  getRecentWhaleTransactions,
  getWhaleTransactionsForToken,
  classifyWhaleActivity,
  getSmartMoneyTrades,
  analyzeSmartMoney,
  getExchangeFlows,
  getTokenExchangeFlows,
  getTopWalletsByChain,
  getWalletProfile,
  trackWallet,
  getTrackedWallets,
  getAccumulationSignal,
  getDormantWallets,
  getWhaleAlerts,
  type SmartMoneyTrade,
  type WhaleTransaction,
} from "../whales.js";

const mockFetch = fetchJSON as ReturnType<typeof vi.fn>;

const BINANCE = "0xBE0eB53F46cd790Cd13851d5EFf43D12404d33E8";
const ETH2_DEPOSIT = "0x00000000219ab540356cBB839Cbe05303d7705Fa";

/**
 * Route fetchJSON by URL: CoinGecko prices, a Blockchair BTC feed holding one
 * 100 BTC transaction (6M USD at 60000), and, when an Etherscan key is set,
 * one 1000 ETH deposit to Binance (3M USD at 3000) for the first whale address.
 */
function routeWhaleFeeds(): void {
  mockFetch.mockImplementation(async (url: string) => {
    if (url.includes("api.coingecko.com") && url.includes("ids=bitcoin")) return { bitcoin: { usd: 60000 } };
    if (url.includes("api.coingecko.com") && url.includes("ids=ethereum")) return { ethereum: { usd: 3000 } };
    if (url.includes("api.blockchair.com/bitcoin/transactions")) {
      return {
        data: [{ block_id: 800001, hash: "btchash", time: "2024-01-01 00:00:00", input_total: 1e10, output_total: 1e10, fee: 1000, input_count: 1, output_count: 1 }],
        context: { state: 800001 },
      };
    }
    if (url.includes("action=txlist&") && url.includes(`address=${ETH2_DEPOSIT}&`)) {
      return {
        status: "1",
        result: [{ hash: "ethhash", from: "0x1111111111111111111111111111111111111111", to: BINANCE, value: "1000000000000000000000", timeStamp: "1700000000", blockNumber: "18000000", isError: "0" }],
      };
    }
    if (url.includes("action=txlist&")) return { status: "0", result: [] };
    throw new Error(`unexpected url ${url}`);
  });
}

describe("whales source adapter", () => {
  beforeEach(() => {
    mockFetch.mockReset();
    vi.stubEnv("ETHERSCAN_API_KEY", "");
    vi.stubEnv("BLOCKCHAIR_API_KEY", "");
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  describe("getChainStats", () => {
    it("returns chain stats", async () => {
      mockFetch.mockResolvedValue({ data: { bitcoin: { data: { blocks: 800000 } } } });
      const result = await getChainStats();
      expect(result).toBeDefined();
    });

    it("handles error", async () => {
      mockFetch.mockRejectedValue(new Error("fail"));
      await expect(getChainStats()).rejects.toThrow();
    });
  });

  describe("getLatestBTCTransactions", () => {
    it("returns recent transactions", async () => {
      mockFetch.mockResolvedValue({ data: [{ hash: "0x1" }] });
      const result = await getLatestBTCTransactions();
      expect(result).toBeDefined();
    });
  });

  describe("getAddressInfo", () => {
    it("returns address info", async () => {
      mockFetch.mockResolvedValue({ data: { "0x1": { address: { balance: 100 } } } });
      const result = await getAddressInfo("bitcoin", "0x1");
      expect(result).toBeDefined();
    });
  });

  describe("getBTCMempool", () => {
    it("returns mempool data", async () => {
      mockFetch.mockResolvedValue({ data: { mempool_transactions: 5000 } });
      const result = await getBTCMempool();
      expect(result).toBeDefined();
    });
  });

  describe("getBTCChart", () => {
    it("returns chart data", async () => {
      mockFetch.mockResolvedValue({ values: [{ x: 1, y: 60000 }] });
      const result = await getBTCChart("market-price");
      expect(result).toBeDefined();
    });
  });

  describe("getETHRichList", () => {
    it("returns ETH rich list", async () => {
      mockFetch.mockResolvedValue({ result: [{ account: "0x1", balance: "1000000" }] });
      const result = await getETHRichList();
      expect(result).toBeDefined();
    });
  });

  describe("getTokenTopHolders", () => {
    it("returns token top holders", async () => {
      mockFetch.mockResolvedValue({ result: [{ TokenHolderAddress: "0x1" }] });
      const result = await getTokenTopHolders("0xdac17f958d2ee523a2206206994597c13d831ec7");
      expect(result).toBeDefined();
    });
  });

  describe("getRecentLargeETHTransfers", () => {
    it("returns large ETH transfers", async () => {
      mockFetch.mockResolvedValue({ result: [{ hash: "0x1", value: "1000000000000000000" }] });
      const result = await getRecentLargeETHTransfers("0x1");
      expect(result).toBeDefined();
    });
  });

  describe("getWhaleOverview", () => {
    it("returns whale overview", async () => {
      mockFetch.mockResolvedValue({ data: { bitcoin: { data: {} } } });
      const result = await getWhaleOverview();
      expect(result).toBeDefined();
    });
  });

  describe("getRecentWhaleTransactions", () => {
    it("returns recent whale txs", async () => {
      vi.stubEnv("ETHERSCAN_API_KEY", "test-key");
      routeWhaleFeeds();
      const result = await getRecentWhaleTransactions();
      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        hash: "btchash",
        blockchain: "bitcoin",
        symbol: "BTC",
        amount: 100,
        amountUsd: 6_000_000,
        transactionType: "whale_transfer",
        blockHeight: 800001,
      });
      expect(result[1]).toMatchObject({
        hash: "ethhash",
        blockchain: "ethereum",
        symbol: "ETH",
        amount: 1000,
        amountUsd: 3_000_000,
        transactionType: "exchange_deposit",
        toLabel: "Binance",
        blockHeight: 18000000,
      });
    });

    it("drops transactions below minUsd", async () => {
      routeWhaleFeeds();
      const result = await getRecentWhaleTransactions({ minUsd: 10_000_000 });
      expect(result).toEqual([]);
    });
  });

  describe("getWhaleTransactionsForToken", () => {
    it("returns token whale txs", async () => {
      vi.stubEnv("ETHERSCAN_API_KEY", "test-key");
      routeWhaleFeeds();
      const result = await getWhaleTransactionsForToken("eth");
      expect(result.map((tx) => tx.hash)).toEqual(["ethhash"]);
    });
  });

  describe("classifyWhaleActivity", () => {
    it("classifies whale activity (sync)", () => {
      const base = { blockchain: "ethereum", from: "0xa", to: "0xb", symbol: "ETH", timestamp: "2024-01-01T00:00:00.000Z", blockHeight: 1 };
      const txs: WhaleTransaction[] = [
        { ...base, hash: "0x1", amount: 100, amountUsd: 200_000, transactionType: "exchange_deposit" },
        { ...base, hash: "0x2", amount: 25, amountUsd: 50_000, transactionType: "exchange_withdrawal" },
        { ...base, hash: "0x3", amount: 50, amountUsd: 100_000, transactionType: "whale_transfer" },
      ];
      const result = classifyWhaleActivity(txs);
      expect(result).toEqual({
        overallSignal: "bearish",
        signalStrength: 86,
        exchangeDeposits: 1,
        exchangeWithdrawals: 1,
        whaleTransfers: 1,
        netExchangeFlow: 150_000,
      });
    });

    it("returns neutral for an empty list", () => {
      expect(classifyWhaleActivity([])).toEqual({
        overallSignal: "neutral",
        signalStrength: 0,
        exchangeDeposits: 0,
        exchangeWithdrawals: 0,
        whaleTransfers: 0,
        netExchangeFlow: 0,
      });
    });
  });

  describe("getSmartMoneyTrades", () => {
    it("returns smart money trades", async () => {
      const result = await getSmartMoneyTrades();
      expect(result).toEqual([]);
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("analyzeSmartMoney", () => {
    it("analyzes smart money trades (sync)", () => {
      const base = { walletLabel: "Fund", timestamp: "2024-01-01T00:00:00.000Z" };
      const trades: SmartMoneyTrade[] = [
        { ...base, wallet: "0x1", token: "ETH", action: "buy", amount: 20, amountUsd: 50_000, hash: "h1" },
        { ...base, wallet: "0x2", token: "ETH", action: "buy", amount: 12, amountUsd: 30_000, hash: "h2" },
        { ...base, wallet: "0x1", token: "BTC", action: "sell", amount: 1, amountUsd: 20_000, hash: "h3" },
      ];
      const result = analyzeSmartMoney(trades);
      expect(result).toEqual({
        consensusBuys: [{ token: "ETH", count: 2, totalUsd: 80_000 }],
        consensusSells: [],
        newPositions: [
          { token: "ETH", wallet: "0x1", amountUsd: 50_000 },
          { token: "ETH", wallet: "0x2", amountUsd: 30_000 },
        ],
        exitingPositions: [{ token: "BTC", wallet: "0x1", amountUsd: 20_000 }],
        topPerformingWallets: [
          { wallet: "0x1", label: "Fund", trades: 2, estimatedPnl: -30_000 },
          { wallet: "0x2", label: "Fund", trades: 1, estimatedPnl: -30_000 },
        ],
        defiTrends: [
          { protocol: "ETH", action: "accumulation", count: 2 },
          { protocol: "BTC", action: "distribution", count: 1 },
        ],
      });
    });
  });

  describe("getExchangeFlows", () => {
    it("returns exchange flows", async () => {
      mockFetch.mockResolvedValue({ result: [{ exchange: "binance" }] });
      const result = await getExchangeFlows();
      expect(result).toBeDefined();
    });
  });

  describe("getTokenExchangeFlows", () => {
    it("returns token exchange flows", async () => {
      mockFetch.mockResolvedValue({ result: [{ exchange: "binance" }] });
      const result = await getTokenExchangeFlows("ETH");
      expect(result).toBeDefined();
    });
  });

  describe("getTopWalletsByChain", () => {
    it("returns top wallets", async () => {
      mockFetch.mockResolvedValue({ result: [{ account: "0x1" }] });
      const result = await getTopWalletsByChain("ethereum");
      expect(result).toBeDefined();
    });
  });

  describe("getWalletProfile", () => {
    it("returns wallet profile", async () => {
      mockFetch.mockResolvedValue({ result: [{ hash: "0x1" }] });
      const result = await getWalletProfile("0x1");
      expect(result).toBeDefined();
    });
  });

  describe("trackWallet", () => {
    it("tracks a wallet (sync)", () => {
      const result = trackWallet("0x1");
      expect(result).toBeDefined();
      expect(result.tracked).toBe(true);
    });
  });

  describe("getTrackedWallets", () => {
    it("returns tracked wallets (sync)", () => {
      const result = getTrackedWallets();
      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe("getAccumulationSignal", () => {
    it("returns accumulation signal", async () => {
      routeWhaleFeeds();
      const result = await getAccumulationSignal("BTC");
      expect(result).toMatchObject({
        symbol: "BTC",
        signal: "neutral",
        strength: 0,
        exchangeNetFlow: 0,
        whaleBalanceChange: 6_000_000,
        period: "24h",
      });
    });

    it("reports insufficient data when the token has no whale transactions", async () => {
      routeWhaleFeeds();
      const result = await getAccumulationSignal("ETH");
      expect(result.signal).toBe("neutral");
      expect(result.interpretation).toContain("Insufficient data");
    });
  });

  describe("getDormantWallets", () => {
    it("returns dormant wallets", async () => {
      mockFetch.mockResolvedValue({ result: [{ account: "0x1" }] });
      const result = await getDormantWallets();
      expect(result).toBeDefined();
    });
  });

  describe("getWhaleAlerts", () => {
    it("returns whale alerts", async () => {
      routeWhaleFeeds();
      const result = await getWhaleAlerts();
      expect(result).toEqual([
        {
          id: "alert-1",
          type: "large_transfer",
          severity: "medium",
          title: "$6.0M BTC large transfer",
          description: "$6.0M in BTC whale transfer on bitcoin",
          blockchain: "bitcoin",
          amountUsd: 6_000_000,
          timestamp: "2024-01-01 00:00:00",
          hash: "btchash",
          addresses: { from: "unknown", to: "unknown" },
        },
      ]);
    });
  });
});
