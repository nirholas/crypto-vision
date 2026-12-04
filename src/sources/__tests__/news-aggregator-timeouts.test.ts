/**
 * Timeout behaviour of src/sources/news-aggregator.ts
 *
 * GET /api/news fans out to every RSS feed and sits behind a 30 second
 * request timeout. These tests pin down the two properties that keep a slow
 * or stalled upstream from turning the whole endpoint into a 504:
 *
 *  1. The per-feed timeout covers the response body, not only the headers.
 *  2. The fan-out as a whole returns what it has within a fixed budget.
 *
 * `fetch` is replaced with a stand-in that follows the real contract: a
 * pending request or body read rejects with an AbortError when its signal
 * aborts, and otherwise never settles.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/cache.js", () => ({
    cache: {
        wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()),
        set: vi.fn(async () => undefined),
    },
}));
vi.mock("../../lib/bq-ingest.js", () => ({ ingestNewsArticles: vi.fn() }));

const COINDESK_FEED = "https://www.coindesk.com/arc/outboundfeeds/rss/";
const NOW = new Date("2026-06-01T12:00:00Z");

const FEED_XML = `<?xml version="1.0"?><rss><channel>
<item><title>Bitcoin holds steady</title><link>https://example.com/a</link>
<description>Markets were quiet.</description><pubDate>Mon, 01 Jun 2026 11:00:00 GMT</pubDate></item>
</channel></rss>`;

/** A promise that settles only by rejecting when the signal aborts. */
function untilAborted(signal: AbortSignal | null | undefined): Promise<never> {
    return new Promise((_, reject) => {
        const fail = () => reject(new DOMException("This operation was aborted", "AbortError"));
        if (signal?.aborted) fail();
        else signal?.addEventListener("abort", fail, { once: true });
    });
}

/** Track whether a promise has settled without awaiting it. */
function track<T>(promise: Promise<T>) {
    const state: { settled: boolean; value?: T } = { settled: false };
    void promise.then(
        (value) => { state.settled = true; state.value = value; },
        () => { state.settled = true; },
    );
    return state;
}

describe("news-aggregator timeouts", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
        vi.resetModules();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it("gives up on a feed that sends headers and then stalls its body", async () => {
        vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => ({
            ok: true,
            status: 200,
            text: () => untilAborted(init?.signal),
            json: () => untilAborted(init?.signal),
        })));
        const { getNews } = await import("../news-aggregator.js");

        const result = track(getNews({ source: "coindesk" }));
        await vi.advanceTimersByTimeAsync(6_000);

        expect(result.settled).toBe(true);
        expect(result.value?.articles).toEqual([]);
    });

    it("returns the feeds that answered when the rest are too slow for the request budget", async () => {
        vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
            if (url === COINDESK_FEED) {
                return { ok: true, status: 200, text: async () => FEED_XML };
            }
            return untilAborted(init?.signal);
        }));
        const { getNews } = await import("../news-aggregator.js");

        const result = track(getNews());
        // GET /api/news is cut off at 30s. Every other feed hangs until its own
        // timeout, so without an overall budget the fan-out needs the full 30s.
        await vi.advanceTimersByTimeAsync(22_000);

        expect(result.settled).toBe(true);
        expect(result.value?.articles.map((a) => a.title)).toEqual(["Bitcoin holds steady"]);
    });

    it("caches a partial result only briefly so skipped feeds are retried soon", async () => {
        vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
            if (url === COINDESK_FEED) {
                return { ok: true, status: 200, text: async () => FEED_XML };
            }
            return untilAborted(init?.signal);
        }));
        const { cache } = await import("../../lib/cache.js");
        const setMock = cache.set as ReturnType<typeof vi.fn>;
        setMock.mockClear();
        const { getNews } = await import("../news-aggregator.js");

        const result = track(getNews());
        await vi.advanceTimersByTimeAsync(22_000);

        expect(result.settled).toBe(true);
        const aggregateWrites = setMock.mock.calls.filter(([key]) => String(key).startsWith("news:all:"));
        expect(aggregateWrites).toHaveLength(1);
        expect(aggregateWrites[0][2]).toBeLessThanOrEqual(60);
    });

    it("does not shorten the cache lifetime when every feed answered in time", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => ({
            ok: true,
            status: 200,
            text: async () => FEED_XML,
            json: async () => ({}),
        })));
        const { cache } = await import("../../lib/cache.js");
        const setMock = cache.set as ReturnType<typeof vi.fn>;
        setMock.mockClear();
        const { getNews } = await import("../news-aggregator.js");

        const result = track(getNews());
        await vi.advanceTimersByTimeAsync(1_000);

        expect(result.settled).toBe(true);
        expect(setMock.mock.calls.filter(([key]) => String(key).startsWith("news:all:"))).toEqual([]);
    });
});
