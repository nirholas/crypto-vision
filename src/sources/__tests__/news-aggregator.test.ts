/**
 * Tests for src/sources/news-aggregator.ts
 *
 * The aggregator fetches RSS with the global `fetch`. It is replaced here by
 * a stand-in that serves fixed feeds for a few sources and 404 for the rest,
 * so the tests never touch the network and the clock is pinned.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/cache.js", () => ({
    cache: {
        wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()),
        set: vi.fn(async () => undefined),
    },
}));
vi.mock("../../lib/bq-ingest.js", () => ({ ingestNewsArticles: vi.fn() }));
vi.mock("../../lib/logger.js", () => ({
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const NOW = new Date("2026-06-01T12:00:00Z");

const COINDESK = "https://www.coindesk.com/arc/outboundfeeds/rss/";
const THEBLOCK = "https://www.theblock.co/rss.xml";
const DECRYPT = "https://decrypt.co/feed";
const BITCOIN_MAGAZINE = "https://bitcoinmagazine.com/.rss/full/";

function item(title: string, link: string, pubDate: string, description = "Report."): string {
    return `<item><title>${title}</title><link>${link}</link>` +
        `<description>${description}</description><pubDate>${pubDate}</pubDate></item>`;
}

function rss(...items: string[]): string {
    return `<?xml version="1.0"?><rss><channel>${items.join("")}</channel></rss>`;
}

/** Feeds served by the fetch stand-in, keyed by URL. Anything else answers 404. */
const FEEDS: Record<string, string> = {
    [COINDESK]: rss(
        item("ETF inflows hit a record", "https://coindesk.example/etf", "Mon, 01 Jun 2026 11:30:00 GMT", "Bitcoin ETF demand keeps rising."),
        item("Stablecoin bill advances", "https://coindesk.example/bill", "Mon, 01 Jun 2026 06:00:00 GMT", "Senate committee votes."),
    ),
    [THEBLOCK]: rss(
        item("Exchange lists new perpetuals", "https://theblock.example/perps", "Sat, 30 May 2026 09:00:00 GMT"),
        item("Report from next week", "https://theblock.example/future", "Mon, 08 Jun 2026 09:00:00 GMT"),
        item("ETF inflows hit a record", "https://theblock.example/etf-copy", "Mon, 01 Jun 2026 11:00:00 GMT"),
    ),
    [BITCOIN_MAGAZINE]: rss(
        item("Lightning capacity grows", "https://bitcoinmagazine.example/ln", "Mon, 01 Jun 2026 10:30:00 GMT", "More bitcoin on lightning."),
    ),
};

function stubFeeds(overrides: Record<string, () => Promise<unknown>> = {}) {
    const fetchMock = vi.fn(async (url: string) => {
        if (overrides[url]) return overrides[url]();
        const xml = FEEDS[url];
        if (xml === undefined) return { ok: false, status: 404, text: async () => "", json: async () => ({}) };
        return { ok: true, status: 200, text: async () => xml, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

async function loadAggregator() {
    return import("../news-aggregator.js");
}

describe("news-aggregator source adapter", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
        // A fresh module per test resets the per-feed circuit breakers.
        vi.resetModules();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    describe("getNews", () => {
        it("merges every feed, newest first, and tags each article with its source", async () => {
            stubFeeds();
            const { getNews } = await loadAggregator();

            const result = await getNews();

            expect(result.articles.map((a) => a.title)).toEqual([
                "ETF inflows hit a record",
                "Lightning capacity grows",
                "Stablecoin bill advances",
                "Exchange lists new perpetuals",
            ]);
            expect(result.articles[0]).toMatchObject({
                url: "https://coindesk.example/etf",
                source: "coindesk",
                sourceName: "CoinDesk",
                category: "general",
                description: "Bitcoin ETF demand keeps rising.",
                publishedAt: "2026-06-01T11:30:00.000Z",
            });
            expect(result.totalCount).toBe(4);
            expect(result.sources).toEqual(["CoinDesk", "Bitcoin Magazine", "The Block"]);
        });

        it("keeps one copy of a headline that several feeds carry", async () => {
            stubFeeds();
            const { getNews } = await loadAggregator();

            const result = await getNews();

            const copies = result.articles.filter((a) => a.title === "ETF inflows hit a record");
            expect(copies).toHaveLength(1);
            expect(copies[0].source).toBe("coindesk");
        });

        it("drops articles dated in the future", async () => {
            stubFeeds();
            const { getNews } = await loadAggregator();

            const result = await getNews();

            expect(result.articles.map((a) => a.title)).not.toContain("Report from next week");
        });

        it("still answers when a feed fails outright", async () => {
            stubFeeds({ [THEBLOCK]: () => Promise.reject(new TypeError("fetch failed")) });
            const { getNews } = await loadAggregator();

            const result = await getNews();

            expect(result.articles.map((a) => a.title)).toEqual([
                "ETF inflows hit a record",
                "Lightning capacity grows",
                "Stablecoin bill advances",
            ]);
        });

        it("fetches only the requested feed when a source is given", async () => {
            const fetchMock = stubFeeds();
            const { getNews } = await loadAggregator();

            const result = await getNews({ source: "theblock" });

            expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([THEBLOCK]);
            expect(result.articles.map((a) => a.title)).toEqual([
                "ETF inflows hit a record",
                "Exchange lists new perpetuals",
            ]);
        });

        it("fetches only the feeds of a category and keeps the articles that belong to it", async () => {
            const fetchMock = stubFeeds();
            const { getNews, getSources } = await loadAggregator();
            const allFeeds = getSources().sources.map((s) => s.url);
            const bitcoinFeeds = getSources().sources.filter((s) => s.category === "bitcoin").map((s) => s.url);

            const result = await getNews({ category: "bitcoin" });

            const feedsFetched = fetchMock.mock.calls.map(([url]) => url).filter((url) => allFeeds.includes(url));
            expect(feedsFetched.sort()).toEqual([...bitcoinFeeds].sort());
            expect(feedsFetched).not.toContain(DECRYPT);
            expect(result.articles.map((a) => a.title)).toEqual(["Lightning capacity grows"]);
        });

        it("paginates and reports where the page sits", async () => {
            stubFeeds();
            const { getNews } = await loadAggregator();

            const result = await getNews({ limit: 3, page: 2 });

            expect(result.articles.map((a) => a.title)).toEqual(["Exchange lists new perpetuals"]);
            expect(result.pagination).toEqual({ page: 2, perPage: 3, totalPages: 2, hasMore: false });
        });
    });

    describe("searchNews", () => {
        it("returns the articles whose title or description contains every word", async () => {
            stubFeeds();
            const { searchNews } = await loadAggregator();

            const result = await searchNews("bitcoin lightning");

            expect(result.articles.map((a) => a.title)).toEqual(["Lightning capacity grows"]);
            expect(result.totalCount).toBe(1);
        });
    });

    describe("getBreakingNews", () => {
        it("returns only articles from the last two hours", async () => {
            stubFeeds();
            const { getBreakingNews } = await loadAggregator();

            const result = await getBreakingNews(5);

            expect(result.articles.map((a) => a.title)).toEqual([
                "ETF inflows hit a record",
                "Lightning capacity grows",
            ]);
            expect(result.totalCount).toBe(2);
        });
    });

    describe("getTrending", () => {
        it("scores the last 24 hours and returns one topic per article", async () => {
            stubFeeds();
            const { getTrending } = await loadAggregator();

            const result = await getTrending(5);

            expect(result.totalCount).toBe(3);
            expect(result.topics.map((t) => t.topic).sort()).toEqual([
                "ETF inflows hit a record",
                "Lightning capacity grows",
                "Stablecoin bill advances",
            ]);
            const scores = result.topics.map((t) => t.score);
            expect(scores).toEqual([...scores].sort((a, b) => b - a));
            expect(result.topics[0]).toMatchObject({
                topic: result.articles[0].title,
                source: result.articles[0].sourceName,
                article: result.articles[0],
            });
        });

        it("takes at most two articles from one source", async () => {
            stubFeeds({
                [COINDESK]: async () => ({
                    ok: true,
                    status: 200,
                    text: async () => rss(
                        item("Bitcoin story one", "https://coindesk.example/1", "Mon, 01 Jun 2026 11:50:00 GMT"),
                        item("Bitcoin story two", "https://coindesk.example/2", "Mon, 01 Jun 2026 11:40:00 GMT"),
                        item("Bitcoin story three", "https://coindesk.example/3", "Mon, 01 Jun 2026 11:30:00 GMT"),
                    ),
                }),
            });
            const { getTrending } = await loadAggregator();

            const result = await getTrending(10);

            expect(result.articles.filter((a) => a.sourceName === "CoinDesk")).toHaveLength(2);
        });
    });

    describe("getNewsByCategory", () => {
        it("returns the category's articles capped at the limit", async () => {
            stubFeeds();
            const { getNewsByCategory } = await loadAggregator();

            const result = await getNewsByCategory("bitcoin", 10);

            expect(result.articles.map((a) => a.title)).toEqual(["Lightning capacity grows"]);
            expect(result.articles[0].category).toBe("bitcoin");
        });
    });

    describe("getHomepageNews", () => {
        it("derives latest, breaking and trending from one aggregation", async () => {
            const fetchMock = stubFeeds();
            const { getHomepageNews, getSources } = await loadAggregator();

            const result = await getHomepageNews({ latestLimit: 2, breakingLimit: 1, trendingLimit: 2 });

            expect(result.latest.articles.map((a) => a.title)).toEqual([
                "ETF inflows hit a record",
                "Lightning capacity grows",
            ]);
            expect(result.latest.totalCount).toBe(4);
            expect(result.breaking.articles.map((a) => a.title)).toEqual(["ETF inflows hit a record"]);
            expect(result.trending.articles).toHaveLength(2);
            const rssCalls = fetchMock.mock.calls.filter(([url]) => getSources().sources.some((s) => s.url === url));
            expect(rssCalls).toHaveLength(getSources().count);
        });
    });

    describe("getSources", () => {
        it("lists every enabled feed with its id, name, url and category", async () => {
            const { getSources } = await loadAggregator();

            const result = getSources();

            expect(result.count).toBe(result.sources.length);
            expect(result.count).toBeGreaterThan(100);
            expect(result.sources).toContainEqual({
                id: "coindesk",
                name: "CoinDesk",
                url: COINDESK,
                category: "general",
            });
        });
    });

    describe("getCategories", () => {
        it("lists categories with their feed counts, largest first", async () => {
            const { getCategories, getSources } = await loadAggregator();

            const { categories } = getCategories();

            const bitcoin = categories.find((c) => c.id === "bitcoin");
            expect(bitcoin?.sourceCount).toBe(getSources().sources.filter((s) => s.category === "bitcoin").length);
            const counts = categories.map((c) => c.sourceCount);
            expect(counts).toEqual([...counts].sort((a, b) => b - a));
            expect(counts.every((n) => n > 0)).toBe(true);
        });
    });
});
