/**
 * Integration tests for Solana routes.
 *
 * Mocks the Jupiter source adapter so no real HTTP calls are made.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// ─── Mock sources BEFORE importing routes ────────────────────

vi.mock("../../sources/jupiter.js", () => ({
  getPrice: vi.fn(),
  getPriceVs: vi.fn(),
  getQuote: vi.fn(),
  getTokenList: vi.fn(),
  getStrictTokenList: vi.fn(),
  getPopularPrices: vi.fn(),
  getTopTokensByMarketCap: vi.fn(),
  searchTokens: vi.fn(),
  POPULAR_MINTS: {
    SOL: "So11111111111111111111111111111111111111112",
    USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  },
}));

import * as jupiter from "../../sources/jupiter.js";
import { solanaRoutes } from "../solana.js";

const app = new Hono().route("/api/solana", solanaRoutes);

beforeEach(() => {
  vi.clearAllMocks();
});

// ═══════════════════════════════════════════════════════════════
// GET /api/solana/price/:token
// ═══════════════════════════════════════════════════════════════

describe("GET /api/solana/price/:token", () => {
  it("returns price for a token", async () => {
    vi.mocked(jupiter.getPrice).mockResolvedValue({
      data: {
        SOL: {
          id: "SOL",
          mintSymbol: "SOL",
          vsToken: "USDC",
          vsTokenSymbol: "USDC",
          price: 150.5,
          timeTaken: 0.01,
        },
      },
    });

    const res = await app.request("/api/solana/price/SOL");
    expect(res.status).toBe(200);

    const json = (await res.json()) as Record<string, any>;
    expect(json.data).toEqual({
      mint: "SOL",
      symbol: "SOL",
      price: 150.5,
      vsToken: "USDC",
      vsTokenSymbol: "USDC",
    });
    expect(jupiter.getPrice).toHaveBeenCalledWith("SOL");
  });

  it("returns 404 when Jupiter has no price for the mint", async () => {
    vi.mocked(jupiter.getPrice).mockResolvedValue({ data: {} });

    const res = await app.request("/api/solana/price/UNKNOWN_MINT");
    expect(res.status).toBe(404);
  });

  it("returns price vs another token when vs param provided", async () => {
    vi.mocked(jupiter.getPriceVs).mockResolvedValue({
      data: {
        SOL: { id: "SOL", price: 0.00225 },
      },
    } as any);

    const res = await app.request("/api/solana/price/SOL?vs=BTC_MINT");
    expect(res.status).toBe(200);

    expect(jupiter.getPriceVs).toHaveBeenCalledWith("SOL", "BTC_MINT");
  });

  it("propagates source errors as 500", async () => {
    vi.mocked(jupiter.getPrice).mockRejectedValue(new Error("Jupiter API down"));

    const res = await app.request("/api/solana/price/SOL");
    expect(res.status).toBe(500);
  });
});

// ═══════════════════════════════════════════════════════════════
// GET /api/solana/prices
// ═══════════════════════════════════════════════════════════════

describe("GET /api/solana/prices", () => {
  it("returns batch prices for multiple ids", async () => {
    vi.mocked(jupiter.getPrice).mockResolvedValue({
      data: {
        SOL: {
          id: "SOL",
          mintSymbol: "SOL",
          vsToken: "USDC",
          vsTokenSymbol: "USDC",
          price: 150,
          timeTaken: 0.01,
        },
        BONK: {
          id: "BONK",
          mintSymbol: "BONK",
          vsToken: "USDC",
          vsTokenSymbol: "USDC",
          price: 0.00002,
          timeTaken: 0.01,
        },
      },
    });

    const res = await app.request("/api/solana/prices?ids=SOL,BONK");
    expect(res.status).toBe(200);

    const json = (await res.json()) as Record<string, any>;
    expect(json.count).toBe(2);
    expect(json.data).toHaveLength(2);

    const sol = json.data.find((p: Record<string, unknown>) => p.mint === "SOL");
    const bonk = json.data.find((p: Record<string, unknown>) => p.mint === "BONK");
    expect(sol.price).toBe(150);
    expect(sol.symbol).toBe("SOL");
    expect(bonk.price).toBe(0.00002);
    expect(jupiter.getPrice).toHaveBeenCalledWith("SOL,BONK");
  });

  it("returns 400 when ids parameter missing", async () => {
    const res = await app.request("/api/solana/prices");
    expect(res.status).toBe(400);

    const json = (await res.json()) as Record<string, any>;
    expect(json.error).toContain("Missing");
  });

  it("uses getPriceVs when vs param provided", async () => {
    vi.mocked(jupiter.getPriceVs).mockResolvedValue({ data: {} } as any);

    const res = await app.request("/api/solana/prices?ids=SOL&vs=USDC_MINT");
    expect(res.status).toBe(200);

    expect(jupiter.getPriceVs).toHaveBeenCalledWith("SOL", "USDC_MINT");
  });
});

// ═══════════════════════════════════════════════════════════════
// GET /api/solana/quote
// ═══════════════════════════════════════════════════════════════

describe("GET /api/solana/quote", () => {
  it("returns swap quote", async () => {
    vi.mocked(jupiter.getQuote).mockResolvedValue({
      inputMint: "SOL_MINT",
      outputMint: "USDC_MINT",
      inAmount: "1000000000",
      outAmount: "150500000",
      otherAmountThreshold: "149000000",
      swapMode: "ExactIn",
      slippageBps: 50,
      priceImpactPct: "0.01",
      routePlan: [
        {
          swapInfo: {
            ammKey: "AMM_KEY",
            label: "Orca",
            inputMint: "SOL_MINT",
            outputMint: "USDC_MINT",
            inAmount: "1000000000",
            outAmount: "150500000",
            feeAmount: "300000",
            feeMint: "SOL_MINT",
          },
          percent: 100,
        },
      ],
    });

    const res = await app.request(
      "/api/solana/quote?inputMint=SOL_MINT&outputMint=USDC_MINT&amount=1000000000",
    );
    expect(res.status).toBe(200);

    const json = (await res.json()) as Record<string, any>;
    expect(json.data.inputAmount).toBe("1000000000");
    expect(json.data.outputAmount).toBe("150500000");
    expect(json.data.otherAmountThreshold).toBe("149000000");
    expect(json.data.routePlan).toEqual([
      {
        ammKey: "AMM_KEY",
        label: "Orca",
        inputMint: "SOL_MINT",
        outputMint: "USDC_MINT",
        inAmount: "1000000000",
        outAmount: "150500000",
        feeAmount: "300000",
        feeMint: "SOL_MINT",
        percent: 100,
      },
    ]);
    expect(jupiter.getQuote).toHaveBeenCalledWith(
      "SOL_MINT",
      "USDC_MINT",
      "1000000000",
      50,
      undefined,
    );
  });

  it("passes slippageBps when provided", async () => {
    vi.mocked(jupiter.getQuote).mockResolvedValue({
      inputMint: "A",
      outputMint: "B",
      inAmount: "100",
      outAmount: "99",
      otherAmountThreshold: "98",
      swapMode: "ExactIn",
      slippageBps: 100,
      priceImpactPct: "0",
      routePlan: [],
    });

    const res = await app.request(
      "/api/solana/quote?inputMint=A&outputMint=B&amount=100&slippageBps=100",
    );
    expect(res.status).toBe(200);
    expect(jupiter.getQuote).toHaveBeenCalledWith("A", "B", "100", 100, undefined);
  });

  it("passes a trimmed dexes list when provided", async () => {
    vi.mocked(jupiter.getQuote).mockResolvedValue({
      inputMint: "A",
      outputMint: "B",
      inAmount: "100",
      outAmount: "99",
      otherAmountThreshold: "98",
      swapMode: "ExactIn",
      slippageBps: 50,
      priceImpactPct: "0",
      routePlan: [],
    });

    await app.request(
      "/api/solana/quote?input_mint=A&output_mint=B&amount=100&dexes=Orca, Raydium",
    );
    expect(jupiter.getQuote).toHaveBeenCalledWith("A", "B", "100", 50, ["Orca", "Raydium"]);
  });

  it("returns 400 when required params missing", async () => {
    const res = await app.request("/api/solana/quote?inputMint=A");
    expect(res.status).toBe(400);

    const json = (await res.json()) as Record<string, any>;
    expect(json.error).toContain("Missing required parameter: output_mint");
    expect(jupiter.getQuote).not.toHaveBeenCalled();
  });

  it("returns 400 when no params at all", async () => {
    const res = await app.request("/api/solana/quote");
    expect(res.status).toBe(400);
  });
});

// ═══════════════════════════════════════════════════════════════
// GET /api/solana/tokens
// ═══════════════════════════════════════════════════════════════

describe("GET /api/solana/tokens", () => {
  it("returns token list with count", async () => {
    vi.mocked(jupiter.getTopTokensByMarketCap).mockResolvedValue([
      {
        address: "SOL_MINT",
        chainId: 101,
        name: "Solana",
        symbol: "SOL",
        decimals: 9,
        logoURI: "https://example.test/sol.png",
        tags: ["native"],
      },
      {
        address: "USDC_MINT",
        chainId: 101,
        name: "USD Coin",
        symbol: "USDC",
        decimals: 6,
        logoURI: "https://example.test/usdc.png",
        tags: ["stablecoin"],
      },
    ]);

    const res = await app.request("/api/solana/tokens");
    expect(res.status).toBe(200);

    const json = (await res.json()) as Record<string, any>;
    expect(json.count).toBe(2);
    expect(json.data).toHaveLength(2);
    expect(json.data[0]).toEqual({
      mint: "SOL_MINT",
      name: "Solana",
      symbol: "SOL",
      decimals: 9,
      logo: "https://example.test/sol.png",
      tags: ["native"],
    });
    expect(jupiter.getTopTokensByMarketCap).toHaveBeenCalledWith(50);
  });

  it("caps the limit query parameter at 200", async () => {
    vi.mocked(jupiter.getTopTokensByMarketCap).mockResolvedValue([]);

    const res = await app.request("/api/solana/tokens?limit=5000");
    expect(res.status).toBe(200);
    expect(jupiter.getTopTokensByMarketCap).toHaveBeenCalledWith(200);
  });

  it("propagates source errors as 500", async () => {
    vi.mocked(jupiter.getTopTokensByMarketCap).mockRejectedValue(new Error("fail"));

    const res = await app.request("/api/solana/tokens");
    expect(res.status).toBe(500);
  });
});

// ═══════════════════════════════════════════════════════════════
// GET /api/solana/tokens/popular
// ═══════════════════════════════════════════════════════════════

describe("GET /api/solana/tokens/popular", () => {
  it("returns popular token prices", async () => {
    vi.mocked(jupiter.getPopularPrices).mockResolvedValue({
      SOL: { id: "SOL", price: 150 },
      BONK: { id: "BONK", price: 0.00002 },
    } as any);

    const res = await app.request("/api/solana/tokens/popular");
    expect(res.status).toBe(200);

    const json = (await res.json()) as Record<string, any>;
    expect(json.SOL.price).toBe(150);
  });

  it("propagates source errors as 500", async () => {
    vi.mocked(jupiter.getPopularPrices).mockRejectedValue(new Error("fail"));

    const res = await app.request("/api/solana/tokens/popular");
    expect(res.status).toBe(500);
  });
});

// ═══════════════════════════════════════════════════════════════
// GET /api/solana/search
// ═══════════════════════════════════════════════════════════════

describe("GET /api/solana/search", () => {
  it("returns search results", async () => {
    vi.mocked(jupiter.searchTokens).mockResolvedValue([
      { address: "BONK_MINT", name: "Bonk", symbol: "BONK", decimals: 5 },
    ] as any);

    const res = await app.request("/api/solana/search?q=bonk");
    expect(res.status).toBe(200);

    const json = (await res.json()) as Record<string, any>;
    expect(json.query).toBe("bonk");
    expect(json.data).toHaveLength(1);
    expect(json.data[0].symbol).toBe("BONK");
  });

  it("returns 400 when q parameter missing", async () => {
    const res = await app.request("/api/solana/search");
    expect(res.status).toBe(400);

    const json = (await res.json()) as Record<string, any>;
    expect(json.error).toContain("Missing");
  });
});

// ═══════════════════════════════════════════════════════════════
// GET /api/solana/price-vs/:token
// ═══════════════════════════════════════════════════════════════

describe("GET /api/solana/price-vs/:token", () => {
  it("returns price vs SOL by default", async () => {
    vi.mocked(jupiter.getPriceVs).mockResolvedValue({ data: { BONK: { price: 0.0001 } } } as any);

    const res = await app.request("/api/solana/price-vs/BONK");
    expect(res.status).toBe(200);

    expect(jupiter.getPriceVs).toHaveBeenCalledWith(
      "BONK",
      "So11111111111111111111111111111111111111112",
    );
  });

  it("uses custom vs token when provided", async () => {
    vi.mocked(jupiter.getPriceVs).mockResolvedValue({ data: {} } as any);

    await app.request("/api/solana/price-vs/SOL?vs=CUSTOM_MINT");
    expect(jupiter.getPriceVs).toHaveBeenCalledWith("SOL", "CUSTOM_MINT");
  });
});

// ═══════════════════════════════════════════════════════════════
// GET /api/solana/tokens/strict
// ═══════════════════════════════════════════════════════════════

describe("GET /api/solana/tokens/strict", () => {
  it("returns strict token list with count", async () => {
    vi.mocked(jupiter.getStrictTokenList).mockResolvedValue([
      { address: "SOL_MINT", name: "Solana", symbol: "SOL", decimals: 9 },
    ] as any);

    const res = await app.request("/api/solana/tokens/strict");
    expect(res.status).toBe(200);

    const json = (await res.json()) as Record<string, any>;
    expect(json.count).toBe(1);
    expect(json.data).toHaveLength(1);
  });

  it("propagates source errors as 500", async () => {
    vi.mocked(jupiter.getStrictTokenList).mockRejectedValue(new Error("fail"));

    const res = await app.request("/api/solana/tokens/strict");
    expect(res.status).toBe(500);
  });
});

// ═══════════════════════════════════════════════════════════════
// GET /api/solana/top-tokens
// ═══════════════════════════════════════════════════════════════

describe("GET /api/solana/top-tokens", () => {
  it("returns top tokens by market cap", async () => {
    vi.mocked(jupiter.getTopTokensByMarketCap).mockResolvedValue([
      { address: "SOL_MINT", name: "Solana", symbol: "SOL" },
    ] as any);

    const res = await app.request("/api/solana/top-tokens");
    expect(res.status).toBe(200);

    const json = (await res.json()) as Record<string, any>;
    expect(json).toHaveLength(1);
  });

  it("propagates source errors as 500", async () => {
    vi.mocked(jupiter.getTopTokensByMarketCap).mockRejectedValue(new Error("fail"));

    const res = await app.request("/api/solana/top-tokens");
    expect(res.status).toBe(500);
  });
});
