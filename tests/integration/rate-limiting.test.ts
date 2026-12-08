/**
 * Rate Limiting Integration Tests — Verify rate limit enforcement and recovery.
 *
 * Spins up the server, exhausts the public tier limit, verifies the 429
 * response and its Retry-After header, and checks that limits are tracked per
 * identity rather than per endpoint.
 */

import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../..");

let serverProcess: ChildProcess | undefined;
let BASE_URL: string;
const API_KEY = "ratelimit-test-key-00000000";

// ─── Setup ───────────────────────────────────────────────────

async function getRandomPort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.listen(0, () => {
      const addr = srv.address();
      if (addr && typeof addr === "object") {
        const port = addr.port;
        srv.close(() => resolvePort(port));
      } else {
        srv.close(() => reject(new Error("Failed to get random port")));
      }
    });
    srv.on("error", reject);
  });
}

async function waitForHealth(url: string, maxAttempts = 60): Promise<void> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 503) return;
    } catch {
      // Not ready
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server did not become healthy at ${url}`);
}

beforeAll(async () => {
  const port = await getRandomPort();
  BASE_URL = `http://localhost:${port}`;

  serverProcess = spawn("npx", ["tsx", "src/index.ts"], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: "test",
      LOG_LEVEL: "warn",
      API_KEYS: `${API_KEY}:pro`,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  serverProcess.stderr?.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    if (text.includes("FATAL") || text.includes("Error")) {
      console.error("[rate-limit-test] Server stderr:", text.trim());
    }
  });

  await waitForHealth(`${BASE_URL}/health`);
}, 60_000);

afterAll(async () => {
  if (serverProcess) {
    serverProcess.kill("SIGTERM");
    await new Promise<void>((resolve) => {
      serverProcess!.on("exit", resolve);
      setTimeout(resolve, 5000);
    });
  }
});

// ─── Helpers ─────────────────────────────────────────────────

async function get(
  path: string,
  apiKey?: string,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    return await fetch(`${BASE_URL}${path}`, {
      headers: {
        Accept: "application/json",
        ...(apiKey ? { "X-API-Key": apiKey } : {}),
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

// ─── Tests ───────────────────────────────────────────────────

// Rate limiting runs before any handler, so these tests use endpoints that
// answer locally. That keeps them about the limiter, not upstream latency.
const LOCAL_ENDPOINT = "/api/ai/providers";
const OTHER_LOCAL_ENDPOINT = "/api";

describe("Rate Limit Headers", () => {
  it("includes X-RateLimit-* headers on successful responses", async () => {
    const res = await get(LOCAL_ENDPOINT, API_KEY);
    expect(res.status).toBe(200);

    expect(Number(res.headers.get("x-ratelimit-limit"))).toBeGreaterThan(0);
    expect(Number(res.headers.get("x-ratelimit-remaining"))).toBeGreaterThanOrEqual(0);
    expect(Number(res.headers.get("x-ratelimit-reset"))).toBeGreaterThan(0);
    expect(res.headers.get("x-ratelimit-tier")).toBe("pro");
  });

  it("X-RateLimit-Remaining decreases with each request", async () => {
    const res1 = await get(LOCAL_ENDPOINT, API_KEY);
    const res2 = await get(LOCAL_ENDPOINT, API_KEY);

    expect(Number(res2.headers.get("x-ratelimit-remaining"))).toBe(
      Number(res1.headers.get("x-ratelimit-remaining")) - 1,
    );
  });
});

describe("Rate Limit Enforcement", () => {
  it("returns 429 with Retry-After once the public tier limit is exceeded", async () => {
    // Requests without a key get the public tier, keyed by client IP.
    const first = await get(LOCAL_ENDPOINT);
    expect(first.status).toBe(200);
    expect(first.headers.get("x-ratelimit-tier")).toBe("public");
    const limit = Number(first.headers.get("x-ratelimit-limit"));
    expect(limit).toBeGreaterThan(0);

    const statuses = [first.status];
    let rateLimited: Response | undefined;
    for (let i = 1; i <= limit; i++) {
      const res = await get(LOCAL_ENDPOINT);
      statuses.push(res.status);
      if (res.status === 429) {
        rateLimited = res;
        break;
      }
    }

    // Exactly `limit` requests succeed, the next one is refused.
    expect(statuses.slice(0, limit).every((s) => s === 200)).toBe(true);
    expect(rateLimited).toBeDefined();
    expect(statuses.length).toBe(limit + 1);

    const retryAfter = Number(rateLimited!.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);
    const body = (await rateLimited!.json()) as { error: string; retryAfter: number };
    expect(body.error).toBe("RATE_LIMIT_EXCEEDED");
    expect(body.retryAfter).toBe(retryAfter);
  });

  it("tracks the limit per identity across endpoints", async () => {
    // The anonymous identity was exhausted above: a different endpoint is
    // still refused, because the counter belongs to the caller, not the path.
    const anonOther = await get(OTHER_LOCAL_ENDPOINT);
    expect(anonOther.status).toBe(429);

    // A different identity (the API key) is unaffected on the same endpoint.
    const keyed = await get(LOCAL_ENDPOINT, API_KEY);
    expect(keyed.status).toBe(200);
    expect(keyed.headers.get("x-ratelimit-tier")).toBe("pro");
  });
});

describe("Rate Limit Graceful Behavior", () => {
  it("server remains stable under sustained load", { timeout: 45_000 }, async () => {
    // Send 50 concurrent requests — server should not crash
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        get(`/api/coins?page=${i + 1}`, API_KEY)
          .then((r) => r.status)
          .catch(() => 0),
      ),
    );

    const crashes = results.filter((s) => s === 500);
    expect(crashes.length).toBe(0);

    // Server should still respond after the burst
    const healthRes = await get("/health");
    expect([200, 503]).toContain(healthRes.status);
  });

  it("different API keys have independent rate limit counters", async () => {
    const key1 = API_KEY;
    const key2 = `different-key-${Date.now()}`;

    const res1 = await get(LOCAL_ENDPOINT, key1);
    const res2 = await get(LOCAL_ENDPOINT, key2);
    const res3 = await get(OTHER_LOCAL_ENDPOINT, key1);

    expect(res1.status).toBe(200);
    expect(res2.status).not.toBe(500);
    expect(res3.status).toBe(200);
    // Key 2's request did not touch key 1's counter: exactly one key 1 request apart.
    expect(Number(res3.headers.get("x-ratelimit-remaining"))).toBe(
      Number(res1.headers.get("x-ratelimit-remaining")) - 1,
    );
  });
});
