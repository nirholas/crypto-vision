/**
 * Tests for src/sources/crypto-news.ts
 *
 * The adapter fetches RSS with the global `fetch`. It is replaced here by a
 * stand-in that serves fixed feeds for two sources and 404 for the rest, so
 * the tests never touch the network and the clock is pinned.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/fetcher.js", () => ({ fetchJSON: vi.fn() }));
vi.mock("../../lib/cache.js", () => ({
    cache: { wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()) },
}));
vi.mock("../../lib/bq-ingest.js", () => ({ ingestNewsArticles: vi.fn() }));
vi.mock("../../lib/logger.js", () => ({
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import {
    NEWS_SOURCES,
    getBreakingNews,
    getNews,
    getSources,
    getTrending,
    searchNews,
} from "../crypto-news.js";

const NOW = new Date("2026-06-01T12:00:00Z");
const COINDESK = "https://www.coindesk.com/arc/outboundfeeds/rss/";
const COINTELEGRAPH = "https://cointelegraph.com/rss";

function item(title: string, link: string, pubDate: string, categories: string[] = []): string {
    return `<item><title>${title}</title><link>${link}</link><description>Report.</description>` +
        `<pubDate>${pubDate}</pubDate>${categories.map((c) => `<category>${c}</category>`).join("")}</item>`;
}

function rss(...items: string[]): string {
    return `<?xml version="1.0"?><rss><channel>${items.join("")}</channel></rss>`;
}

const FEEDS: Record<string, string> = {
    [COINDESK]: rss(
        item("ETF inflows hit a record", "https://coindesk.example/etf", "Mon, 01 Jun 2026 11:30:00 GMT", ["Markets", "Bitcoin"]),
        item("Stablecoin bill advances", "https://coindesk.example/bill", "Mon, 01 Jun 2026 06:00:00 GMT", ["Policy"]),
    ),
    [COINTELEGRAPH]: rss(
        item("Miners expand capacity", "https://cointelegraph.example/miners", "Mon, 01 Jun 2026 10:30:00 GMT", ["Bitcoin"]),
        item("ETF inflows hit a record", "https://cointelegraph.example/etf-copy", "Mon, 01 Jun 2026 11:00:00 GMT", ["Markets"]),
    ),
};

/** A promise that settles only by rejecting when the signal aborts. */
function untilAborted(signal: AbortSignal | null | undefined): Promise<never> {
    return new Promise((_, reject) => {
        const fail = () => reject(new DOMException("This operation was aborted", "AbortError"));
        if (signal?.aborted) fail();
        else signal?.addEventListener("abort", fail, { once: true });
    });
}

function stubFeeds(feeds: Record<string, string> = FEEDS) {
    const fetchMock = vi.fn(async (url: string) => {
        const xml = feeds[url];
        if (xml === undefined) return { ok: false, status: 404, text: async () => "" };
        return { ok: true, status: 200, text: async () => xml };
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

describe("crypto-news source adapter", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    describe("getNews", () => {
        it("merges every feed, newest first, without repeating a headline", async () => {
            const fetchMock = stubFeeds();

            const result = await getNews({});

            expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual(NEWS_SOURCES.map((s) => s.rssUrl).sort());
            expect(result.articles.map((a) => a.title)).toEqual([
                "ETF inflows hit a record",
                "Miners expand capacity",
                "Stablecoin bill advances",
            ]);
            expect(result.articles[0]).toMatchObject({
                url: "https://coindesk.example/etf",
                source: "coindesk",
                sourceName: "CoinDesk",
                publishedAt: "2026-06-01T11:30:00.000Z",
                categories: ["Markets", "Bitcoin"],
            });
            expect(result.totalCount).toBe(3);
            expect(result.sources.sort()).toEqual(["coindesk", "cointelegraph"]);
        });

        it("returns an empty list when no feed has articles", async () => {
            stubFeeds({});

            const result = await getNews({});

            expect(result.articles).toEqual([]);
            expect(result.totalCount).toBe(0);
            expect(result.sources).toEqual([]);
        });

        it("fetches only the requested source", async () => {
            const fetchMock = stubFeeds();

            const result = await getNews({ source: "cointelegraph" });

            expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([COINTELEGRAPH]);
            expect(result.articles.map((a) => a.title)).toEqual([
                "ETF inflows hit a record",
                "Miners expand capacity",
            ]);
        });

        it("filters by category tag", async () => {
            stubFeeds();

            const result = await getNews({ category: "policy" });

            expect(result.articles.map((a) => a.title)).toEqual(["Stablecoin bill advances"]);
        });

        it("gives up on a feed that sends headers and then stalls its body", async () => {
            vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => ({
                ok: true,
                status: 200,
                text: () => untilAborted(init?.signal),
            })));
            let settled = false;
            let articles: unknown;

            void getNews({ source: "coindesk" }).then((r) => { settled = true; articles = r.articles; });
            await vi.advanceTimersByTimeAsync(11_000);

            expect(settled).toBe(true);
            expect(articles).toEqual([]);
        });
    });

    describe("searchNews", () => {
        it("matches the query against titles and descriptions", async () => {
            stubFeeds();

            const result = await searchNews("miners");

            expect(result.articles.map((a) => a.title)).toEqual(["Miners expand capacity"]);
            expect(result.totalCount).toBe(1);
        });
    });

    describe("getBreakingNews", () => {
        it("returns only articles from the last two hours", async () => {
            stubFeeds();

            const result = await getBreakingNews(5);

            expect(result.articles.map((a) => a.title)).toEqual([
                "ETF inflows hit a record",
                "Miners expand capacity",
            ]);
            expect(result.totalCount).toBe(2);
        });
    });

    describe("getTrending", () => {
        it("counts category tags across articles, most frequent first", async () => {
            stubFeeds();

            const result = await getTrending(2);

            expect(result.topics).toEqual([
                { topic: "bitcoin", count: 2 },
                { topic: "markets", count: 1 },
            ]);
        });
    });

    describe("getSources", () => {
        it("lists every configured feed", () => {
            const result = getSources();

            expect(result.count).toBe(NEWS_SOURCES.length);
            expect(result.sources.map((s) => s.id)).toEqual(NEWS_SOURCES.map((s) => s.id));
            expect(result.sources[0]).toMatchObject({ id: "coindesk", name: "CoinDesk" });
        });
    });
});
