/**
 * Tests for src/sources/social.ts
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/fetcher.js", () => ({ fetchJSON: vi.fn() }));
vi.mock("../../lib/cache.js", () => ({
    cache: { wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()) },
}));

import { fetchJSON } from "../../lib/fetcher.js";
import {
    getSocialProfile,
    getSocialProfiles,
    getCryptoCompareSocial,
    getCryptoCompareSocialHistory,
    getLunarMetrics,
    getLunarTopCoins,
    getLunarFeed,
    getFearGreed,
    getFearGreedHistory,
    getSocialDashboard,
    getAggregatedSocialStats,
    getSocialTrending,
    getSocialVolume,
    getSocialSentiment,
    getSocialInfluencers,
    getRedditActivity,
    getGitHubActivity,
    computeSocialPriceCorrelation,
} from "../social.js";

const mockFetch = fetchJSON as ReturnType<typeof vi.fn>;

/** Answer fetchJSON by the first URL fragment that matches; any other URL rejects. */
function routeFetch(routes: Array<[string, unknown]>): void {
    mockFetch.mockImplementation(async (url: string) => {
        for (const [fragment, payload] of routes) {
            if (url.includes(fragment)) return payload;
        }
        throw new Error(`unexpected url ${url}`);
    });
}

const COINGECKO_SEARCH = {
    coins: [
        { id: "wrapped-bitcoin", symbol: "WBTC", name: "Wrapped Bitcoin", market_cap_rank: 15 },
        { id: "bitcoin", symbol: "BTC", name: "Bitcoin", market_cap_rank: 1 },
        { id: "bitcoin-cash", symbol: "BCH", name: "Bitcoin Cash", market_cap_rank: 20 },
    ],
};

const COINGECKO_BITCOIN = {
    id: "bitcoin",
    name: "Bitcoin",
    symbol: "btc",
    community_data: {
        twitter_followers: 1000,
        reddit_subscribers: 5000,
        reddit_accounts_active_48h: 250,
        telegram_channel_user_count: 200,
    },
    developer_data: {
        forks: 100,
        stars: 500,
        subscribers: 50,
        total_issues: 100,
        closed_issues: 80,
        pull_requests_merged: 10,
        commit_count_4_weeks: 5,
    },
    developer_score: 70,
    community_score: 60,
    sentiment_votes_up_percentage: 80,
    sentiment_votes_down_percentage: 20,
};

const BTC_ROUTES: Array<[string, unknown]> = [
    ["/search?query=BTC", COINGECKO_SEARCH],
    ["/coins/bitcoin?", COINGECKO_BITCOIN],
    ["lunarcrush.com/api4/public/coins/BTC/v1", { averageSentiment: 60 }],
];

describe("social source adapter", () => {
    beforeEach(() => { mockFetch.mockReset(); });

    describe("getSocialProfile", () => {
        it("returns social profile", async () => {
            mockFetch.mockResolvedValue({ community_data: { twitter_followers: 1000 } });
            const result = await getSocialProfile("bitcoin");
            expect(result).toBeDefined();
        });

        it("handles error", async () => {
            mockFetch.mockRejectedValue(new Error("fail"));
            await expect(getSocialProfile("bitcoin")).rejects.toThrow();
        });
    });

    describe("getSocialProfiles", () => {
        it("returns multiple profiles", async () => {
            mockFetch.mockResolvedValue({ community_data: { twitter_followers: 100 } });
            const result = await getSocialProfiles(["bitcoin", "ethereum"]);
            expect(result).toBeDefined();
        });
    });

    describe("getCryptoCompareSocial", () => {
        it("returns CryptoCompare social data", async () => {
            mockFetch.mockResolvedValue({ Data: { General: {} } });
            const result = await getCryptoCompareSocial(1182);
            expect(result).toBeDefined();
        });
    });

    describe("getCryptoCompareSocialHistory", () => {
        it("returns social history", async () => {
            mockFetch.mockResolvedValue({ Data: [{ time: 1, comments: 10 }] });
            const result = await getCryptoCompareSocialHistory(1182);
            expect(result).toBeDefined();
        });
    });

    describe("getLunarMetrics", () => {
        it("returns LunarCrush metrics", async () => {
            mockFetch.mockResolvedValue({ data: [{ galaxy_score: 80 }] });
            const result = await getLunarMetrics("BTC");
            expect(result).toBeDefined();
        });
    });

    describe("getLunarTopCoins", () => {
        it("returns top coins by social metric", async () => {
            mockFetch.mockResolvedValue({ data: [{ symbol: "BTC" }] });
            const result = await getLunarTopCoins();
            expect(result).toBeDefined();
        });
    });

    describe("getLunarFeed", () => {
        it("returns social feed", async () => {
            mockFetch.mockResolvedValue({ data: [{ title: "BTC update" }] });
            const result = await getLunarFeed("BTC");
            expect(result).toBeDefined();
        });
    });

    describe("getFearGreed", () => {
        it("returns fear & greed index", async () => {
            mockFetch.mockResolvedValue({ data: [{ value: "72", value_classification: "Greed" }] });
            const result = await getFearGreed();
            expect(result).toBeDefined();
        });
    });

    describe("getFearGreedHistory", () => {
        it("returns historical fear & greed", async () => {
            mockFetch.mockResolvedValue({ data: [{ value: "72" }, { value: "65" }] });
            const result = await getFearGreedHistory(30);
            expect(result).toBeDefined();
        });
    });

    describe("getSocialDashboard", () => {
        it("returns dashboard data", async () => {
            mockFetch.mockResolvedValue({ data: [{ value: "72" }] });
            const result = await getSocialDashboard();
            expect(result).toBeDefined();
        });
    });

    describe("getAggregatedSocialStats", () => {
        it("returns aggregated stats", async () => {
            routeFetch(BTC_ROUTES);
            const result = await getAggregatedSocialStats("BTC");
            expect(result.symbol).toBe("BTC");
            expect(result.coinGecko).toMatchObject({ id: "bitcoin", twitterFollowers: 1000, redditSubscribers: 5000 });
            expect(result.lunarCrush).toEqual({ averageSentiment: 60 });
            expect(result.cryptoCompare).toBeNull();
            expect(result.composite).toEqual({
                totalSocialFollowers: 6200,
                devScore: 70,
                communityScore: 60,
                sentimentScore: 60,
            });
        });
    });

    describe("getSocialTrending", () => {
        it("returns trending social coins", async () => {
            routeFetch([
                [
                    "/search/trending",
                    { coins: [{ item: { id: "bitcoin", coin_id: 1, name: "Bitcoin", symbol: "BTC", market_cap_rank: 1, thumb: "", price_btc: 1, score: 0 } }] },
                ],
                ["coins/list/v2", { data: [{ symbol: "BTC", name: "Bitcoin" }, { symbol: "ETH", name: "Ethereum" }] }],
            ]);
            const result = await getSocialTrending();
            expect(result).toEqual([
                { id: "bitcoin", name: "Bitcoin", symbol: "BTC", marketCapRank: 1, priceBtc: 1, source: "coingecko" },
                { id: "eth", name: "Ethereum", symbol: "ETH", marketCapRank: null, priceBtc: 0, source: "lunarcrush" },
            ]);
        });
    });

    describe("getSocialVolume", () => {
        it("returns social volume data", async () => {
            mockFetch.mockResolvedValue({ Data: [{ time: 1, comments: 100 }] });
            const result = await getSocialVolume(1182);
            expect(result).toBeDefined();
        });
    });

    describe("getSocialSentiment", () => {
        it("returns sentiment analysis", async () => {
            routeFetch(BTC_ROUTES);
            const result = await getSocialSentiment("BTC");
            expect(result).toEqual({
                symbol: "BTC",
                overall: "bullish",
                score: 36,
                breakdown: {
                    coinGeckoUp: 80,
                    coinGeckoDown: 20,
                    lunarCrushSentiment: 60,
                    twitterSentiment: "positive",
                },
                sources: ["coingecko", "lunarcrush"],
            });
        });
    });

    describe("getSocialInfluencers", () => {
        it("returns influencer data", async () => {
            mockFetch.mockResolvedValue({ data: [{ name: "whale" }] });
            const result = await getSocialInfluencers("BTC");
            expect(result).toBeDefined();
        });
    });

    describe("getRedditActivity", () => {
        it("returns Reddit data", async () => {
            routeFetch(BTC_ROUTES);
            const result = await getRedditActivity("BTC");
            expect(result).toEqual({
                symbol: "BTC",
                subscribers: 5000,
                activeAccounts: 250,
                postsPerDay: 0,
                commentsPerDay: 0,
                growthRate: 5,
                sources: ["coingecko"],
            });
        });
    });

    describe("getGitHubActivity", () => {
        it("returns GitHub data", async () => {
            routeFetch(BTC_ROUTES);
            const result = await getGitHubActivity("BTC");
            expect(result).toEqual({
                symbol: "BTC",
                forks: 100,
                stars: 500,
                subscribers: 50,
                totalIssues: 100,
                closedIssues: 80,
                pullRequestsMerged: 10,
                commitCount4Weeks: 5,
                issueCloseRate: 80,
                activityScore: 80,
                sources: ["coingecko"],
            });
        });
    });

    describe("computeSocialPriceCorrelation", () => {
        it("returns correlation data", async () => {
            mockFetch.mockResolvedValue({ Data: [{ time: 1, comments: 10 }] });
            const result = await computeSocialPriceCorrelation("BTC", 1182, 30);
            expect(result).toBeDefined();
        });
    });
});
