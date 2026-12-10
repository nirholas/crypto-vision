# Crypto Vision

Crypto Vision is a self-hosted crypto intelligence REST API, written in TypeScript on Hono, that aggregates market, DeFi, derivatives, on-chain, news, governance and macro data from public upstream APIs behind one cached, rate-limited HTTP interface with a WebSocket feed and an optional AI agent layer. You run it yourself with Node.js or Docker.

```bash
git clone https://github.com/nirholas/crypto-vision.git && cd crypto-vision
npm install && cp .env.example .env
npm run dev   # http://localhost:8080, no API keys required for the free upstreams
```

```bash
curl "http://localhost:8080/api/price?ids=bitcoin,solana&vs_currencies=usd"
```

```json
{
  "data": {
    "bitcoin": { "usd": 48211, "usd_24h_change": -0.3611330714209847 },
    "solana": { "usd": 60.12, "usd_24h_change": -0.3709309482500558 }
  },
  "timestamp": "2026-12-10T08:35:52.051Z",
  "meta": { "cached": false, "latencyMs": 159, "source": "coingecko" }
}
```

That is a real response captured from a local run on 2026-12-10; prices change. Links: the [project page](https://nirholas.github.io/crypto-vision/) (a landing page for the three.ws hosted API, which is a different deployment from the code in this repository) and the [x402 manifest](https://three.ws/.well-known/x402.json) for per-datapoint access settled in USDC.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-≥22.20-green)](https://nodejs.org/)
[![Hono](https://img.shields.io/badge/Hono-4.13-orange)](https://hono.dev/)

> This repository is proprietary software, not open source. See [License](#license).

---

## Table of Contents

- [Overview](#overview)
- [Quick Start](#quick-start)
- [FAQ](#faq)
- [Environment Variables](#environment-variables)
- [Architecture](#architecture)
- [API Reference](#api-reference)
- [Data Sources](#data-sources)
- [Packages](#packages)
- [Apps](#apps)
- [AI Agents](#ai-agents)
- [Workers & Ingestion](#workers--ingestion)
- [Telegram Bot](#telegram-bot)
- [Infrastructure](#infrastructure)
- [Training & Fine-Tuning](#training--fine-tuning)
- [BigQuery Data Warehouse](#bigquery-data-warehouse)
- [Testing](#testing)
- [Monitoring & Observability](#monitoring--observability)
- [Self-Hosting](#self-hosting)
- [Performance](#performance)
- [Project Structure](#project-structure)
- [Documentation](#documentation)
- [License](#license)

---

## Overview

Crypto Vision is a crypto data aggregation, intelligence and AI service built on TypeScript and the Hono framework. It provides:

- **470+ REST routes** across 40 route modules (market data, DeFi, on-chain analytics, derivatives, news, AI, governance, macroeconomics, and more)
- **39 data source modules** (CoinGecko, DeFiLlama, Binance, Bybit, OKX, Deribit, dYdX, Hyperliquid, L2Beat, Messari, Token Terminal, GeckoTerminal, Jupiter, DePin Scan, etc.)
- **43 specialized AI agents** for DeFi strategy, trading, security analysis, governance and education
- **Real-time WebSocket feeds** for prices, trades, news, alerts and gas on a unified `/ws` endpoint, plus per-topic paths
- **Anomaly detection engine** using Modified Z-Score and EWMA algorithms across 16 anomaly types
- **RAG-powered semantic search** with multi-provider embeddings (Vertex AI, OpenAI)
- **Multi-provider AI** with automatic fallback chain: Groq → Gemini → OpenAI → Anthropic → OpenRouter
- **Two-tier caching** (in-memory LRU + Redis) with stampede protection and stale-while-revalidate
- **Circuit breaker** pattern per upstream host with exponential backoff
- **BigQuery data warehouse** definitions (18 base tables, an embeddings table and 9 daily summary tables)
- **ML pipeline scripts** for training data generation, fine-tuning (Gemini and open-source models), evaluation and inference serving
- **GCP infrastructure as code** (Terraform, Cloud Run, Pub/Sub, Scheduler, Kubernetes manifests)

---

## Quick Start

### Prerequisites

- **Node.js `^22.20.0` or `>=24.5.0`** (ESM required)
- **PostgreSQL 16** (optional, only for the Telegram bot)
- **Redis 7** (optional, for distributed caching)
- **Google Cloud** credentials (optional, for BigQuery/Pub/Sub/Vertex AI)

### Local Development

```bash
# Clone the repository
git clone https://github.com/nirholas/crypto-vision.git
cd crypto-vision

# Install dependencies
npm install

# Copy and configure environment variables
cp .env.example .env  # Edit with your API keys

# Start development server (hot-reload via tsx)
npm run dev

# Server starts on http://localhost:8080
curl http://localhost:8080/health
```

The server reads `.env` from the working directory at startup. Every entry is optional: with no keys set, the free upstreams (CoinGecko, DeFiLlama, Alternative.me and others) still answer. A variable already set in the shell, by Docker or by your host always wins over the file, and blank entries (`KEY=`) are ignored. To use another port, set `PORT` in `.env`.

### Docker

Both commands read the `.env` file created above, so run `cp .env.example .env` first.

```bash
# Build and run the main API server
docker build -t crypto-vision .
docker run -p 8080:8080 --env-file .env crypto-vision

# Or use Docker Compose (API + Redis + PostgreSQL + a cron container that warms the cache)
docker compose up

# Optional profiles: the Next.js dashboard and three ingestion workers
docker compose --profile dashboard --profile workers up
```

### Docker Compose - Ingestion Workers

```bash
# Start ingestion workers (market, defi, news, dex, derivatives, governance, macro, onchain)
docker compose -f docker-compose.ingest.yml up
```

### NPM Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start dev server with hot-reload (tsx) |
| `npm run build` | Compile TypeScript (`tsc -p tsconfig.build.json && tsc-alias`) |
| `npm start` | Run compiled build (`node dist/src/index.js`) |
| `npm test` | Run all tests (Vitest) |
| `npm run test:watch` | Run tests in watch mode |
| `npm run test:e2e` | Run end-to-end tests |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | TypeScript type checking |
| `npm run export` | Export all data from BigQuery |
| `npm run export:dry-run` | List what an export would write without writing it |
| `npm run export:download` | Download exported files from Cloud Storage |
| `npm run export:import-pg` | Import exported data to PostgreSQL |

Database migrations go through Drizzle Kit directly (they need `DATABASE_URL`):

| Command | Description |
|---|---|
| `npx drizzle-kit generate` | Generate Drizzle ORM migrations |
| `npx drizzle-kit migrate` | Apply database migrations |
| `npx drizzle-kit push` | Push schema changes |
| `npx drizzle-kit studio` | Open Drizzle Studio |

---

## FAQ

**What is Crypto Vision?**
A self-hosted REST API written in TypeScript on [Hono](https://hono.dev/). It calls public crypto data APIs (CoinGecko, DeFiLlama, Binance, Bybit, OKX, GeckoTerminal, Snapshot, L2Beat, GoPlus, mempool and RSS news feeds, among 39 source modules), caches the results and serves them from one set of routes with a consistent response envelope. It also ships a WebSocket feed, 43 AI agent definitions, an anomaly detection engine and optional GCP data-pipeline code.

**Does it need an API key?**
No. Every environment variable is optional. Without keys the server uses the free upstreams, and requests to it run on the `public` tier (30 requests per minute per IP). Optional upstream keys raise the upstream rate limits (for example `COINGECKO_API_KEY`). The `/api/ai` and `/api/agents/*/run` routes need at least one AI provider key (`GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` or `OPENROUTER_API_KEY`). To give your own clients a higher tier, set `API_KEYS` (for example `key1:basic,key2:pro`) and send the key as `X-API-Key` or `Authorization: Bearer`.

**Is it free and open source?**
No to open source. The [LICENSE](LICENSE) is "All rights reserved": the software may not be used, copied, modified or distributed without the copyright owner's written permission. Reading the code on GitHub is not a licence to run it. Ask through [GitHub Discussions](https://github.com/nirholas/crypto-vision/discussions) or an issue. The upstream APIs it calls have their own terms and free-tier limits.

**Is https://cryptocurrency.cv this project?**
No. That domain serves the Free Crypto News Next.js app, whose source is vendored in this repository as [apps/news](apps/news) with its own README and license file. It does not serve this Hono API's routes (they return 404 there), and this repository does not deploy there. The [project page](https://nirholas.github.io/crypto-vision/) describes a hosted API run on three.ws, which is also a different deployment from running this code yourself.

**How is it different from calling CoinGecko or DeFiLlama directly?**
It puts about 40 route modules behind one API, adds a two-tier cache (in-memory LRU plus optional Redis) with stampede protection, per-host circuit breakers with backoff, per-tier rate limiting and Prometheus metrics, and keeps working with stale data when an upstream fails. It does not replace those providers: it depends on them, and their own rate limits still apply (see [docs/COINGECKO_RATE_LIMITING.md](docs/COINGECKO_RATE_LIMITING.md)).

**How do I run it?**
Node.js `^22.20.0` or `>=24.5.0`: `npm install`, `cp .env.example .env`, `npm run dev`, then `curl http://localhost:8080/health`. With Docker: `docker build -t crypto-vision . && docker run -p 8080:8080 --env-file .env crypto-vision`, or `docker compose up` for the API with Redis and PostgreSQL. See [Quick Start](#quick-start) and [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md).

**What does it cost to run?**
The server itself runs on a small Node.js or Docker host with no cloud dependency. Costs come from what you add: AI provider usage, paid upstream keys, and the optional GCP stack (BigQuery, Pub/Sub, Cloud Run, Vertex AI), which [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) estimates.

**Is there an MCP server?**
Not at the repository root, and nothing here is published to npm as an MCP server. The monorepo contains MCP server packages under [`packages/`](packages) (`binance-mcp`, `bnbchain-mcp`, `ucai`, and an unpublished `mcp-server`). See [Packages](#packages).

**Is there a Claude Code plugin?**
Yes. `.claude-plugin/marketplace.json` defines a marketplace with one plugin, `crypto-vision`, containing a skill that teaches an agent to run this API from a clone and query it. In Claude Code: `/plugin marketplace add nirholas/crypto-vision`, then `/plugin install crypto-vision@crypto-vision`.

**Which routes exist?**
See [API Reference](#api-reference). The generated route index in [docs/API_REFERENCE.md](docs/API_REFERENCE.md) lists every method and path in the code, and `GET /api` on a running server returns a JSON directory.

---

## Environment Variables

> See [docs/SECURITY_GUIDE.md](docs/SECURITY_GUIDE.md) for secrets management best practices.

Every variable is optional. The tables below list what the server reads (`src/lib/env.ts` validates them at startup); `.env.example` carries the same list with comments.

### Core

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `8080` | Server port |
| `NODE_ENV` | No | `development` | Environment (`development` / `production` / `test`) |
| `LOG_LEVEL` | No | `info` | Pino log level |
| `CORS_ORIGINS` | No | all origins in development | Comma-separated list of allowed CORS origins |
| `SHUTDOWN_TIMEOUT_MS` | No | `15000` | Graceful shutdown timeout in milliseconds |

### API Keys - Data Sources

| Variable | Required | Description |
|---|---|---|
| `COINGECKO_API_KEY` | No | CoinGecko API key (higher rate limits) |
| `COINGECKO_PRO` | No | `true` to use the CoinGecko Pro base URL (default: `false`) |
| `COINCAP_API_KEY` | No | CoinCap key for the real-time price WebSocket |
| `COINGLASS_API_KEY` | No | CoinGlass derivatives, funding rates and liquidations |
| `CRYPTOCOMPARE_API_KEY` | No | CryptoCompare social and historical data |
| `CRYPTOPANIC_API_KEY` | No | CryptoPanic sentiment-tagged news |
| `LUNARCRUSH_API_KEY` | No | LunarCrush social metrics |
| `MESSARI_API_KEY` | No | Messari research and metrics |
| `TOKEN_TERMINAL_API_KEY` | No | Token Terminal protocol revenue data |
| `COINMARKETCAL_API_KEY` | No | CoinMarketCal calendar events |
| `ETHERSCAN_API_KEY` | No | Etherscan on-chain data (rate-limited without a key) |
| `OWLRACLE_API_KEY` | No | Owlracle gas price estimates |
| `RESERVOIR_API_KEY` | No | Reservoir NFT market data |
| `BLOCKCHAIR_API_KEY` | No | Blockchair whale transaction tracking |
| `BEACONCHAIN_API_KEY` | No | Beaconchain ETH staking data |
| `RATED_API_KEY` | No | Rated.network validator performance data |
| `SOLANA_RPC_URL` | No | Solana RPC endpoint (default: the public mainnet-beta RPC) |

### AI Providers

| Variable | Required | Description |
|---|---|---|
| `GROQ_API_KEY` | No | Groq API key (primary AI provider) |
| `GEMINI_API_KEY` | No | Google Gemini API key (fallback #1) |
| `OPENAI_API_KEY` | No | OpenAI API key (fallback #2) |
| `ANTHROPIC_API_KEY` | No | Anthropic API key (fallback #3) |
| `OPENROUTER_API_KEY` | No | OpenRouter API key (final fallback) |

At least one is needed for the `/api/ai` and `/api/agents` endpoints.

### Database & Cache

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | For Bot | PostgreSQL connection string |
| `REDIS_URL` | No | Redis connection string (in-memory cache and rate limiting are used without it) |
| `CACHE_MAX_ENTRIES` | No | Max entries in the in-memory LRU cache (default: `200000`) |

### Google Cloud

| Variable | Required | Description |
|---|---|---|
| `GCP_PROJECT_ID` | For GCP features | Google Cloud project ID (BigQuery, Pub/Sub and Vertex AI stay disabled without it) |
| `GCP_REGION` | No | Google Cloud region (default: `us-central1`) |
| `BQ_DATASET` | No | BigQuery dataset name (default: `crypto_vision`) |
| `BQ_MAX_BYTES` | No | BigQuery max bytes billed per query (default: `1000000000`) |

### Authentication

Requests without a key get the public tier (30 requests per minute).

| Variable | Required | Description |
|---|---|---|
| `API_KEYS` | No | Comma-separated keys with an optional tier suffix, for example `key1:basic,key2:pro,key3:enterprise`. Tiers: `basic` (200 rpm, the default), `pro` (2000 rpm), `enterprise` (10000 rpm) |
| `ADMIN_API_KEYS` | No | Comma-separated admin keys for the key management endpoints |

### Telegram Bot

| Variable | Required | Description |
|---|---|---|
| `CRYPTO_VISION_ENABLED` | No | Enable the Telegram bot (`true`/`false`, default: `false`) |
| `TELEGRAM_BOT_TOKEN` | For Bot | Telegram bot token from @BotFather |

---

## Architecture

> See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full architecture deep-dive.

```
┌──────────────────────────────────────────────────────────────────┐
│                        Clients                                   │
│   REST API  │  WebSocket  │  Telegram Bot  │  Dashboard/Apps     │
└──────┬──────┴──────┬──────┴───────┬────────┴──────┬──────────────┘
       │             │              │               │
┌──────▼─────────────▼──────────────▼───────────────▼──────────────┐
│                     Hono HTTP Server (src/index.ts)               │
│  ┌────────────────────────────────────────────────────────────┐   │
│  │ Middleware: CORS │ Auth │ Rate-Limit │ Compression │ ETag  │   │
│  │            │ Metrics │ Response Envelope │ Request Timeout │   │
│  └────────────────────────────────────────────────────────────┘   │
│                                                                   │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────────┐ │
│  │ 40 Route │  │ WebSocket│  │ Anomaly  │  │ AI + RAG Pipeline│ │
│  │ Modules  │  │ Manager  │  │ Engine   │  │ Multi-Provider   │ │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └───────┬──────────┘ │
└───────┼──────────────┼─────────────┼────────────────┼────────────┘
        │              │             │                │
┌───────▼──────────────▼─────────────▼────────────────▼────────────┐
│                        Core Libraries (src/lib/)                  │
│  ┌─────────┐  ┌────────────┐  ┌──────────┐  ┌────────────────┐  │
│  │ Fetcher │  │ Two-Tier   │  │ Bounded  │  │ Vector Store   │  │
│  │ Circuit │  │ Cache      │  │ Queue    │  │ (BigQuery /    │  │
│  │ Breaker │  │ LRU+Redis  │  │ AI:50/2k │  │  In-Memory)    │  │
│  └────┬────┘  └─────┬──────┘  └────┬─────┘  └───────┬────────┘  │
└───────┼─────────────┼──────────────┼─────────────────┼───────────┘
        │             │              │                 │
┌───────▼─────────────▼──────────────▼─────────────────▼───────────┐
│               39 Data Source Modules (src/sources/)               │
│  CoinGecko │ DeFiLlama │ Binance │ Bybit │ OKX │ L2Beat │ ...   │
└───────┬──────────────────────────────────────────────────────────┘
        │
┌───────▼──────────────────────────────────────────────────────────┐
│                    Storage & Messaging                            │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────────┐   │
│  │PostgreSQL│  │  Redis   │  │ BigQuery │  │  Pub/Sub       │   │
│  │(Drizzle) │  │(ioredis) │  │ (28 tbl)│  │ (5 tiers)     │   │
│  └──────────┘  └──────────┘  └──────────┘  └────────────────┘   │
└──────────────────────────────────────────────────────────────────┘
```

### Key Architectural Patterns

**Two-Tier Cache** - In-memory LRU (200,000 entries) with optional Redis L2. Features stampede protection (coalesced requests), stale-while-revalidate (serve stale data while refreshing), per-key TTL, and background refresh.

**Circuit Breaker** - Per-host circuit breakers with configurable failure thresholds. States: CLOSED → OPEN (after 5 failures) → HALF-OPEN (probe after 30s). Prevents cascade failures to upstream APIs.

**Bounded Concurrency Queue** - AI requests are bounded to 50 concurrent / 2,000 queued by default (`AI_CONCURRENCY`, `AI_MAX_QUEUE`). Prevents overloading AI providers and manages backpressure.

**Multi-Provider AI Fallback** - Automatic failover chain: Groq → Gemini → OpenAI → Anthropic → OpenRouter. If one provider is down, the next in chain handles the request transparently.

**4-Tier API Authentication** - Public (30 rpm), Basic (200 rpm), Pro (2,000 rpm), Enterprise (10,000 rpm). Header-based API key authentication with per-tier rate limiting.

**Response Envelope** - Successful `/api/*` JSON responses are wrapped as `{ data, meta: { cached, latencyMs, source } }`; errors use `{ error, code, timestamp }`.

---

## API Reference

> See [docs/API_REFERENCE.md](docs/API_REFERENCE.md) for parameters and the generated index of every route, and [docs/API_AUTHENTICATION.md](docs/API_AUTHENTICATION.md) for auth tiers and rate limits.

The server registers 471 routes across 40 route modules, plus `/`, `/health`, `/metrics`, `/api` (a JSON directory of endpoints) and `/api/ready` (readiness probe). [`openapi.yaml`](openapi.yaml) is an OpenAPI 3.1 description of a subset (44 paths); the route index in `docs/API_REFERENCE.md` is the complete list.

### Request and response conventions

- Successful `/api/*` JSON responses are wrapped as `{ "data": ..., "meta": { "cached", "latencyMs", "source" } }`. When a handler already returns a `data` field, `meta` is merged in next to it.
- Errors are `{ "error": "message", "code": "NOT_FOUND", "timestamp": "..." }` with the matching HTTP status. Rate limiting returns `429` with `{ "error": "RATE_LIMIT_EXCEEDED", "message", "retryAfter" }`.
- Auth is optional: send `X-API-Key: <key>` or `Authorization: Bearer <key>`. There is no query-string key. Keys come from the `API_KEYS` and `ADMIN_API_KEYS` environment variables.
- Responses carry `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` and `X-RateLimit-Tier` headers.

### Route domains

Every row is a route module mounted in `src/index.ts`; the count is the number of routes it registers.

| Prefix | Routes | Covers |
|---|---:|---|
| `/api` | 38 | Coins, prices, charts, categories, global stats, Fear & Greed, trending, search |
| `/api/admin/export` | 4 | BigQuery export (admin key) |
| `/api/agents` | 9 | Agent catalog, search, run, multi-agent and orchestration |
| `/api/aggregate` | 7 | Multi-source prices, tickers, history, market overview |
| `/api/ai` | 19 | AI analysis: sentiment, digests, signals, comparisons, Q&A (needs an AI provider key) |
| `/api/analytics` | 21 | Market regime, correlation, drawdown, heat maps and other analytics |
| `/api/anomalies` | 5 | Anomaly events, config, stats and stream |
| `/api/bitcoin` | 23 | Bitcoin network, blocks, mempool, difficulty, addresses |
| `/api/calendar` | 7 | Crypto events calendar |
| `/api/cex` | 11 | Centralized exchange tickers, order books, klines |
| `/api/crypto-vision` | 7 | Telegram bot web API: leaderboards, caller profiles, trending tokens, group stats |
| `/api/defi` | 18 | Protocols, TVL, yields, stablecoins, chains, bridges, fees, DEX volumes |
| `/api/depin` | 5 | DePIN projects and metrics |
| `/api/derivatives` | 6 | Funding, open interest, liquidations, long/short |
| `/api/dex` | 9 | DEX pools, new and trending pools, tokens (GeckoTerminal) |
| `/api/etf` | 8 | Crypto ETF flows and premiums |
| `/api/exchanges` | 17 | Exchange rankings and details |
| `/api/gas` | 5 | Multi-chain gas prices |
| `/api/gmgn` | 3 | GMGN wallets, trades, categories |
| `/api/governance` | 7 | DAO proposals, spaces and votes (Snapshot) |
| `/api/keys` | 2 | API key management and usage |
| `/api/l2` | 3 | Layer 2 summary, TVL and activity (L2Beat) |
| `/api/macro` | 8 | Indices, DXY, VIX, bonds, commodities |
| `/api/news` | 18 | Crypto news by topic, source and search |
| `/api/news-feed` | 8 | Aggregated RSS news feed |
| `/api/nft` | 17 | NFT collections, listings, activity |
| `/api/onchain` | 26 | Gas, Bitcoin, ERC-20 and chain data |
| `/api/oracles` | 7 | Chainlink, Pyth and DIA feeds |
| `/api/perps` | 19 | Perpetual futures across Bybit, OKX, Hyperliquid, dYdX, Deribit |
| `/api/portfolio` | 10 | Portfolio value, analysis, backtests, correlation |
| `/api/research` | 18 | Asset research (Messari, CryptoCompare) |
| `/api/search` | 3 | Smart and natural-language search, suggestions |
| `/api/security` | 6 | Token, address, approval and dApp security (GoPlus) |
| `/api/social` | 18 | Social stats, sentiment, developer activity |
| `/api/solana` | 23 | Solana tokens, prices, DEX, memecoins, NFTs |
| `/api/staking` | 18 | Staking yields, validators, liquid staking |
| `/api/unlocks` | 11 | Token unlock schedules |
| `/api/whales` | 27 | Whale transactions, alerts, accumulation |

### Examples

```bash
curl "http://localhost:8080/api/coins?per_page=10"
curl "http://localhost:8080/api/price?ids=bitcoin,solana&vs_currencies=usd"
curl "http://localhost:8080/api/defi/protocols"
curl "http://localhost:8080/api/fear-greed"
curl "http://localhost:8080/api/aggregate/prices/BTC"
curl "http://localhost:8080/api/agents"
```

### Health and metrics

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Status (`healthy` or `degraded`, with HTTP 503 when degraded), version, uptime, dependency checks, cache and circuit breaker state, queues, WebSocket clients, memory |
| `GET` | `/api/ready` | Readiness probe |
| `GET` | `/metrics` | Prometheus metrics |

### WebSocket endpoints

> See [docs/WEBSOCKET.md](docs/WEBSOCKET.md) for message schemas, throttling, and client examples.

| Path | Description |
|---|---|
| `/ws` | Unified endpoint with channel subscriptions (prices, trades, news, alerts, gas) |
| `/ws/prices` | Real-time price stream (CoinCap upstream, 5 Hz throttle) |
| `/ws/bitcoin` | Bitcoin mempool and block updates (Mempool.space) |
| `/ws/trades` | Live DEX trades (DexScreener) |
| `/ws/alerts` | Anomaly detection alerts |
| `/ws/status` | Plain HTTP `GET` (not a socket): connection counts and channel subscription stats |

---

## Data Sources

> See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) for adapter configuration and rate limit details.

39 modules in `src/sources/` connect to external APIs:

| Source | File | Data |
|---|---|---|
| **CoinGecko** | `coingecko.ts` | Prices, market data, trending, categories, history |
| **DeFiLlama** | `defillama.ts` | TVL, yields, stablecoins, DEX volumes, bridges |
| **Alternative.me** | `alternative.ts` | Fear & Greed Index |
| **Binance** | `binance.ts`, `binance-ws.ts` | Order books, trades, klines, ticker, funding, WebSocket streams |
| **Bybit** | `bybit.ts` | Order books, trades, klines, funding rates |
| **OKX** | `okx.ts` | Order books, trades, klines, funding rates |
| **Deribit** | `deribit.ts` | Options, futures, volatility surface |
| **dYdX** | `dydx.ts` | Perpetual markets, funding rates |
| **Hyperliquid** | `hyperliquid.ts` | Perpetual markets, funding, open interest |
| **CoinCap** | `coincap.ts` | Real-time prices (WebSocket upstream) |
| **CoinGlass** | `coinglass.ts` | Open interest, liquidations, funding |
| **CoinLore** | `coinlore.ts` | Global market stats |
| **CryptoCompare** | `cryptocompare.ts` | Social stats, historical data |
| **GeckoTerminal** | `geckoterminal.ts` | DEX pools, trending pairs, OHLCV |
| **Jupiter** | `jupiter.ts` | Solana token prices, DEX aggregation |
| **GMGN** | `gmgn.ts` | Wallet and trade data |
| **L2Beat** | `l2beat.ts` | Layer 2 TVL and risk data |
| **Messari** | `messari.ts` | Fundamental metrics, profiles |
| **Token Terminal** | `tokenterminal.ts` | Revenue, earnings, P/E ratios |
| **Bitcoin/Blockchain** | `bitcoin.ts`, `blockchain.ts` | Network stats, mempool, hashrate |
| **EVM** | `evm.ts` | EVM chain RPC data |
| **GoPlus** | `goplus.ts` | Token security audits |
| **Snapshot** | `snapshot.ts` | Governance proposals, voting |
| **DePin Scan** | `depinscan.ts` | DePIN project data |
| **Yahoo Finance** | `macro.ts` | Macro indicators (DXY, S&P 500, VIX, bonds) |
| **NFT Sources** | `nft.ts` | NFT collections and marketplaces |
| **Oracles** | `oracles.ts` | Chainlink, Band, Pyth data |
| **Social** | `social.ts` | Social metrics |
| **Staking** | `staking.ts` | Staking yields, validators |
| **Unlocks** | `unlocks.ts` | Token unlock schedules |
| **Whales** | `whales.ts` | Whale transaction tracking |
| **Portfolio** | `portfolio.ts` | Portfolio analytics |
| **Calendar** | `calendar.ts`, `coinmarketcal.ts` | Crypto events |
| **News** | `crypto-news.ts`, `news-aggregator.ts` | News from 12+ outlets |
| **ETF** | `etf.ts` | Crypto ETF flow data |

---

## Packages

> See [docs/PACKAGES.md](docs/PACKAGES.md) for full package API documentation.

Seven packages live in `packages/`. Four of them (`binance-mcp`, `bnbchain-mcp`, `sweep`, `ucai`) are vendored copies of projects that also live in their own repositories; each keeps its own `package.json`, and its metadata belongs to that project.

### `@nirholas/erc8004-agent-runtime` - [packages/agent-runtime](packages/agent-runtime)
ERC-8004 compliant agent runtime for decentralized AI agents with A2A (Agent-to-Agent) messaging and x402 micropayments.

**Key exports:**
- `ERC8004Agent` - Base agent class with lifecycle management
- `A2AHandler` - Agent-to-Agent communication protocol handler
- `TaskManager` - Task queue management for agent workloads
- `x402Middleware` - HTTP 402 micropayment middleware
- `IdentityManager` - On-chain identity management
- `ReputationManager` - Agent reputation scoring
- `searchAgents`, `connectToAgent` - Agent discovery and connection
- Middleware: `authMiddleware`, `rateLimitMiddleware`, `loggingMiddleware`

**Stack:** TypeScript, Hono, ethers.js, EventEmitter3

### `@nirholas/binance-mcp-server` - [packages/binance-mcp](packages/binance-mcp)
MCP (Model Context Protocol) server for Binance exchange. Provides AI-accessible tools for spot trading, staking, wallet management, NFTs, Binance Pay, and mining.

**Stack:** TypeScript, `@modelcontextprotocol/sdk`, `@binance/*` SDK packages

### `@nirholas/bnbchain-mcp` - [packages/bnbchain-mcp](packages/bnbchain-mcp)
MCP server for BNB Chain with dual support for BSC (EVM smart contracts) and Greenfield (decentralized storage).

**Stack:** TypeScript, `@modelcontextprotocol/sdk`, `@bnb-chain/greenfield-js-sdk`, ethers.js

### `@nirholas/crypto-market-data` - [packages/market-data](packages/market-data)
Standalone crypto market data service, Edge Runtime compatible. Aggregates CoinGecko, DeFiLlama, and Fear & Greed data with built-in caching and rate limiting.

**Stack:** TypeScript, Edge Runtime compatible

### `@crypto-vision/mcp-server` - [packages/mcp-server](packages/mcp-server)
A standalone "Universal Crypto MCP Server" with stdio, SSE and HTTP transports and many protocol modules (`packages/mcp-server/modules`). It is marked `private` in its `package.json`, is not published to npm, and does not wrap this repository's REST API. Write operations use a `PRIVATE_KEY` environment variable, so read its modules before you run it.

**Stack:** TypeScript, `@modelcontextprotocol/sdk`

### `sweep` - [packages/sweep](packages/sweep)
Multi-chain dust sweeper with DeFi routing. Sweeps small token balances across chains, consolidating them via DEX routes.

**Stack:** TypeScript, Hono, ethers.js, `@solana/web3.js`, bullmq, drizzle-orm

### `abi-to-mcp` (UCAI) - [packages/ucai](packages/ucai)
Universal Contract AI Interface - Python tool that generates MCP servers from Ethereum ABI files. Published on PyPI as `abi-to-mcp`. Web builder at [mcp.ucai.tech](https://mcp.ucai.tech).

**Stack:** Python, `mcp`, web3.py

---

## Apps

Three frontend applications in `apps/`:

### Dashboard - [apps/dashboard](apps/dashboard)

**`crypto-data-aggregator`** - Next.js dashboard for real-time crypto market data visualization. Features DeFi analytics, portfolio tracking, and watchlists.

**Stack:** Next.js, React, TypeScript

### News - [apps/news](apps/news)

**`free-crypto-news`** - Next.js crypto news aggregator with AI-powered analysis. Aggregates 12+ sources with sentiment tracking. Includes MCP integration, mobile app, CLI tool, browser extension, and embeddable widget. README available in 50+ languages.

**Stack:** Next.js, React, TypeScript, MCP

### Video - [apps/video](apps/video)

**`@crypto-vision/video`** - Remotion project for generating x402 Gas Station promotional videos programmatically.

**Stack:** Remotion, React, TypeScript

---

## AI Agents

> See [docs/AGENTS.md](docs/AGENTS.md) for the agent guide.

**43 AI agents** are defined as JSON files in `agents/src/` (the `@nirholas/ai-agents-library` package in `agents/`, v1.42.0) and loaded at startup by `src/lib/agents.ts`. Each has a system prompt, opening questions, tags and a category. Running one calls an AI provider you configure (see [AI Providers](#ai-providers)) and can enrich the prompt with live data from this API.

### Agent Categories

Counts come from `GET /api/agents/categories` on a local server.

| Category | Count | Examples |
|---|---:|---|
| **defi** | 14 | DeFi Yield Farming Strategist, DeFi Protocol Comparison Expert, DEX Aggregator Route Optimizer |
| **crypto** | 6 | Crypto News Analyst, Crypto Narrative & Trend Analyst, Crypto Alpha & Signal Detector |
| **tools** | 6 | APY vs APR Educator, Gas Cost Optimization Expert, Impermanent Loss Calculator |
| **security** | 6 | Cross-Chain Bridge Security Analyst, Smart Contract Security Auditor, MEV Protection Advisor |
| **trading** | 5 | DeFi Airdrop Hunter, DeFi Portfolio Rebalancing Advisor, Crypto Tax Strategy Advisor |
| **governance** | 3 | DAO Governance Proposal Analyst, DAO Treasury & Resource Analyst |
| **education** | 2 | DeFi Beginner Onboarding Mentor |
| **programming** | 1 | Sperax Bridge Assistant |

Ten agents are specific to the Sperax ecosystem (`sperax-*`, `spa-tokenomics-analyst`, `usds-stablecoin-expert`, `vespa-optimizer`).

### Agent Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/agents` | List agents (also reports whether an AI provider is configured) |
| `GET` | `/api/agents/:id` | One agent definition |
| `GET` | `/api/agents/categories` | Category counts |
| `GET` | `/api/agents/search` | Search agents (`?q=`) |
| `GET` | `/api/agents/discover` | Find agents relevant to a query (`?q=`, `?limit=`) |
| `GET` | `/api/agents/orchestrate/templates` | Orchestration workflow templates |
| `POST` | `/api/agents/:id/run` | Run one agent: `{ "message", "context"?, "enrich"?, "maxTokens"? }` |
| `POST` | `/api/agents/multi` | Run 1 to 5 agents on one message: `{ "agents": [...], "message", "context"? }` |
| `POST` | `/api/agents/orchestrate` | Plan and run a multi-agent workflow: `{ "question", "template"?, "context"? }` |

```bash
# List all agents
curl http://localhost:8080/api/agents

# Run one agent (needs an AI provider key in .env)
curl -X POST http://localhost:8080/api/agents/defi-yield-farmer/run \
  -H "Content-Type: application/json" \
  -d '{"message": "Compare stablecoin yield strategies and their risks"}'

# Run several agents on the same question
curl -X POST http://localhost:8080/api/agents/multi \
  -H "Content-Type: application/json" \
  -d '{"agents": ["defi-risk-scoring-engine", "defi-yield-farmer"], "message": "Analyze the risk of a stablecoin yield strategy"}'
```

### Supported Languages

Agent prompts exist in 18 languages: English, Arabic, Bulgarian, German, Spanish, Persian, French, Italian, Japanese, Korean, Dutch, Polish, Portuguese (Brazil), Russian, Turkish, Vietnamese, Chinese (Simplified) and Chinese (Traditional). The files are in `agents/locales/<agent>/index.<locale>.json`.

---

## Workers & Ingestion

> See [docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md) for worker configuration, scheduling, and troubleshooting.

15 worker files in `src/workers/` provide background data ingestion:

### Worker Architecture

All workers extend `WorkerBase` which provides:
- **Periodic fetching** with configurable intervals
- **Dual-write** to BigQuery (streaming inserts) and Pub/Sub
- **Exponential backoff** on failures
- **Graceful shutdown** handling
- **Health reporting**

### Available Workers

| Worker | File | Interval | Description |
|---|---|---|---|
| Market Ingest | `ingest-market.ts` | 1-2 min | Prices, market cap, volume from CoinGecko |
| DeFi Ingest | `ingest-defi.ts` | 5 min | TVL, yields, protocol data from DeFiLlama |
| News Ingest | `ingest-news.ts` | 10 min | Crypto news from multiple outlets |
| DEX Ingest | `ingest-dex.ts` | 2 min | DEX trades, pools, trending pairs |
| Derivatives Ingest | `ingest-derivatives.ts` | 2 min | Options, futures, funding rates |
| Governance Ingest | `ingest-governance.ts` | 30 min | DAO proposals, votes |
| Macro Ingest | `ingest-macro.ts` | 1 hour | Macroeconomic indicators |
| On-Chain Ingest | `ingest-onchain.ts` | 5 min | On-chain metrics, gas prices |

### Indexing Workers

| Worker | File | Description |
|---|---|---|
| Agent Indexer | `index-agents.ts` | Indexes AI agents into vector store |
| Governance Indexer | `index-governance.ts` | Indexes governance proposals |
| News Indexer | `index-news.ts` | Indexes news articles for RAG |
| Protocol Indexer | `index-protocols.ts` | Indexes DeFi protocol data |
| Historical Backfill | `backfill-historical.ts` | Backfills historical data |

### Running Workers

```bash
# Via Docker Compose
docker compose -f docker-compose.ingest.yml up

# Individual workers (each file in src/workers/ is its own entry point)
npx tsx src/workers/ingest-market.ts
npx tsx src/workers/ingest-defi.ts
npx tsx src/workers/ingest-news.ts
```

---

## Telegram Bot

> See [docs/TELEGRAM_BOT.md](docs/TELEGRAM_BOT.md) for bot commands, configuration, and deployment.

A full-featured Telegram trading bot in `src/bot/` built on the grammy framework.

### Features

- **Trading Calls** - Post buy/sell calls with P&L tracking
- **Leaderboard** - Global and group leaderboards ranked by ROI
- **Hardcore Mode** - Gamified challenge mode with elimination and prizes
- **Portfolio Tracking** - Track positions across tokens
- **PNL Cards** - Visual profit/loss summary cards
- **Insider Alerts** - Smart money movement notifications
- **Premium Tiers** - Subscription-based premium features
- **Referral System** - User referral tracking and rewards
- **Multi-Group Support** - Works across multiple Telegram groups

### Database Schema

PostgreSQL schema at `src/bot/db/schema.ts` (Drizzle ORM) includes tables for:
- Users, groups, channels
- Trading calls with entry/exit prices
- Leaderboard snapshots
- Hardcore mode sessions and participants
- PNL history
- Premium subscriptions
- Referral tracking
- Insider alerts

### Enabling the Bot

```bash
# Set environment variables
CRYPTO_VISION_ENABLED=true
TELEGRAM_BOT_TOKEN=your-telegram-bot-token
DATABASE_URL=postgresql://user:pass@host:5432/cryptovision

# The bot starts automatically with the main server
npm run dev
```

---

## Infrastructure

> See [docs/INFRASTRUCTURE.md](docs/INFRASTRUCTURE.md) for Terraform modules and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for CI/CD pipelines.

### Google Cloud Platform (GCP)

The primary deployment target is GCP Cloud Run with supporting services:

| Service | Purpose |
|---|---|
| **Cloud Run** | Main API + worker containers |
| **BigQuery** | Data warehouse (28 tables, see below) |
| **Pub/Sub** | Event messaging (5-tier topic architecture) |
| **Cloud Scheduler** | Cron jobs for workers, retraining |
| **Memorystore (Redis)** | Distributed cache |
| **Secret Manager** | API keys and credentials |
| **Vertex AI** | Embeddings and model training |
| **VPC** | Private networking |

### Terraform

16 Terraform files in `infra/terraform/` (plus a `terraform.tfvars.example`) define the GCP resources:

```bash
cd infra/terraform
terraform init
terraform plan
terraform apply
```

Key files: `main.tf`, `cloud_run.tf`, `redis.tf`, `bigquery.tf`, `pubsub.tf`, `scheduler.tf`, `secrets.tf`, `network.tf`, `iam.tf`, `monitoring.tf`, `vertex.tf`, `gke-gpu.tf`, `export.tf`, `apis.tf`

### Kubernetes

13 Kubernetes manifests in `infra/k8s/` for GKE deployment (a `kustomization.yml` ties them together):

- `deployment.yml` - Main API deployment
- `hpa.yml` - Horizontal Pod Autoscaler
- `redis.yml` - Redis StatefulSet
- `cronjobs.yml` - Ingestion worker CronJobs
- `policies.yml` - Network policies
- `training-job.yaml` - ML training Job
- `inference-deployment.yaml` - Model inference serving

### Pub/Sub Topic Architecture

5-tier messaging defined in `infra/pubsub/topics.yaml`:

| Tier | Latency | Topics |
|---|---|---|
| **Realtime** | < 1s | `crypto-vision-realtime` |
| **Frequent** | 1-2 min | `crypto-vision-frequent` |
| **Standard** | 5-10 min | `crypto-vision-standard` |
| **Hourly** | 30-60 min | `crypto-vision-hourly` |
| **Daily** | 24 hours | `crypto-vision-daily` |

Each topic has a BigQuery subscription and a dead-letter topic (`*-dlq`).

### CI/CD

Google Cloud Build pipelines:
- `cloudbuild.yaml` - Main API build and deploy
- `cloudbuild-workers.yaml` - Worker containers build and deploy

### Quick Setup

```bash
# Full GCP setup (interactive)
bash infra/setup.sh

# Teardown
bash infra/teardown.sh
```

---

## Training & Fine-Tuning

> See [docs/ML_TRAINING.md](docs/ML_TRAINING.md) for the full training pipeline guide.

Complete ML pipeline in `scripts/training/`:

### Training Data Generation

```bash
# Generate training data from BigQuery
npx tsx scripts/training/generate-training-data.ts

# Validate generated data
npx tsx scripts/training/validate-data.ts
```

### Gemini Fine-Tuning

```bash
# Fine-tune Gemini via Vertex AI
npx tsx scripts/training/finetune-gemini.ts

# Evaluate fine-tuned models
npx tsx scripts/training/eval-models.ts
```

### Open-Source Model Training

```bash
# Prepare data in Alpaca format
npx tsx scripts/training/opensource/prepare-data.ts

# Train with LoRA (QLoRA 4-bit quantization)
python scripts/training/opensource/train.py

# Benchmark against baselines
python scripts/training/opensource/benchmark.py

# Export to GGUF/ONNX
python scripts/training/opensource/export.py
```

### Inference Serving

```bash
# Serve fine-tuned model with vLLM
python scripts/inference/serve.py

# Health check
python scripts/inference/healthcheck.py
```

Kubernetes resources: `infra/k8s/training-job.yaml`, `infra/k8s/inference-deployment.yaml`

---

## BigQuery Data Warehouse

> See [docs/DATABASE.md](docs/DATABASE.md) for schema details and [docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md) for the ingestion path.

SQL definitions live in `infra/bigquery/`: `001-dataset.sql` (dataset), `002-tables.sql` (18 tables), `embeddings.sql` (embeddings table) and `003-materialized-views.sql` (9 daily summary tables rebuilt with `CREATE OR REPLACE TABLE`).

### Tables

| Category | Tables |
|---|---|
| **Market** | `market_snapshots`, `ohlc_candles`, `fear_greed`, `exchange_snapshots` |
| **DeFi** | `defi_protocols`, `yield_pools`, `chain_tvl`, `stablecoin_supply`, `funding_rounds`, `dex_pairs` |
| **Derivatives** | `derivatives_snapshots` |
| **Blockchain** | `bitcoin_network`, `gas_prices`, `whale_movements` |
| **Governance** | `governance_proposals` |
| **News** | `news_articles` |
| **Platform** | `agent_interactions`, `anomaly_events`, embeddings (`embeddings.sql`) |

### Daily summary tables

`daily_market_summary`, `daily_defi_tvl`, `daily_yield_summary`, `daily_derivatives_summary`, `daily_fear_greed`, `daily_chain_tvl`, `daily_gas_summary`, `daily_stablecoin_supply`, `daily_dex_volume`.

### Data Export

```bash
# Export all BigQuery data
npm run export

# Export embeddings
npx tsx scripts/export-embeddings.ts

# Import to PostgreSQL
npm run export:import-pg
```

---

## Testing

> See [docs/TESTING.md](docs/TESTING.md) for test writing guidelines and CI integration.

Comprehensive test suite using Vitest:

### Test Categories

| Type | Location | Count | Description |
|---|---|---|---|
| **Unit** | `tests/lib/` | 35 files | Core library modules |
| **Route** | `tests/routes/` | 10 files | API route handlers |
| **Integration** | `tests/integration/` | 3 files | API flows, rate limiting, WebSocket flows |
| **E2E** | `tests/e2e/` | 1 file | Smoke tests against running server |
| **Benchmarks** | `tests/benchmarks/` | 1 file | Performance benchmarks |
| **Fuzz** | `tests/fuzz/` | 1 file | Fuzz testing for API inputs |
| **Load** | `tests/load/` | 3 files | Load tests (smoke, soak, stress) |

### Running Tests

```bash
# All tests
npm test

# E2E tests (the suite starts its own server on a random port)
npm run test:e2e

# Specific test file
npx vitest tests/lib/cache.test.ts

# Watch mode
npx vitest --watch
```

### Key Test Files

- `tests/lib/cache.test.ts` - Two-tier cache with stampede protection
- `tests/lib/fetcher.test.ts` - Circuit breaker and retry logic
- `tests/lib/anomaly.test.ts` - Anomaly detection algorithms
- `tests/lib/queue.test.ts` - Bounded concurrency queue
- `tests/lib/auth.test.ts` - API key authentication tiers
- `tests/lib/search.test.ts` - Semantic search and intent detection
- `tests/lib/embeddings.test.ts` - Multi-provider embedding generation
- `tests/lib/rag.test.ts` - RAG pipeline
- `tests/lib/orchestrator.test.ts` - Multi-agent orchestration

---

## Monitoring & Observability

> See [docs/MONITORING.md](docs/MONITORING.md) for Grafana dashboards, alerting rules, and [docs/ANOMALY_DETECTION.md](docs/ANOMALY_DETECTION.md) for the anomaly detection engine.

### Prometheus Metrics

Available at `/metrics`:

| Metric | Type | Description |
|---|---|---|
| `http_requests_total` | Counter | Total HTTP requests by method, path, status |
| `http_request_duration_seconds` | Histogram | Request latency distribution |
| `upstream_requests_total` | Counter | Upstream API calls by source, status |
| `upstream_request_duration_seconds` | Histogram | Upstream latency |
| `cache_hits_total` / `cache_misses_total` | Counter | Cache hit/miss rates |
| `cache_size` | Gauge | Current cache size |
| `websocket_connections` | Gauge | Active WebSocket connections |
| `queue_size` | Gauge | Current queue depth |
| `queue_concurrency` | Gauge | Active concurrent tasks |
| `circuit_breaker_state` | Gauge | Circuit breaker states per host |

### Structured Logging

Pino-based structured JSON logging with:
- Request ID tracking
- Latency measurement
- Error context
- Configurable log levels via `LOG_LEVEL`

### Health Check

`GET /health` returns HTTP 200 with `"status": "healthy"`, or HTTP 503 with `"status": "degraded"` when Redis is unreachable, an upstream circuit breaker is open, or routes are running on fallback data. The body (abridged) looks like:

```json
{
  "status": "healthy",
  "version": "0.1.2",
  "uptime": 260,
  "timestamp": "2026-12-10T08:35:55.122Z",
  "checks": { "redis": { "status": "up" }, "memory": { "status": "up" }, "coingecko": { "status": "up" } },
  "cache": { "memoryEntries": 8, "memoryMaxSize": 200000, "memoryHitRate": 0 },
  "circuitBreakers": { "api.coingecko.com": { "state": "closed", "failures": 0 } },
  "queues": { "ai": { "running": 0, "queued": 0, "concurrency": 50, "maxQueue": 2000 } },
  "websockets": { "clients": { "prices": 0, "bitcoin": 0, "trades": 0, "alerts": 0 } },
  "memory": { "rss": 201, "heapUsed": 68 }
}
```

---

## Self-Hosting

See [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) for the complete self-hosting guide, including:

- Minimal setup (Node.js only, no cloud dependencies)
- Docker deployment
- Full GCP deployment with Terraform
- Scaling and production hardening
- Cost estimation

---

## Performance

See [docs/PERFORMANCE.md](docs/PERFORMANCE.md) for detailed benchmarks and optimization guide, including:

- Response time targets (< 200ms cached, < 2s upstream)
- Cache optimization strategies
- Connection pooling
- Memory management
- Load testing methodology

---

## Project Structure

```
crypto-vision/
├── src/                        # Main application source
│   ├── index.ts                # Entry point - Hono server, middleware, route mounting
│   ├── routes/                 # 40 route modules (market, defi, ai, agents, etc.)
│   ├── sources/                # 39 data source modules
│   ├── lib/                    # Core libraries (cache, fetcher, queue, auth, anomaly, etc.)
│   ├── workers/                # 15 background ingestion & indexing workers
│   └── bot/                    # Telegram crypto vision (grammy)
│       └── db/schema.ts        # PostgreSQL schema (Drizzle ORM)
├── packages/                   # Standalone packages
│   ├── agent-runtime/          # ERC-8004 agent runtime (A2A + x402)
│   ├── binance-mcp/            # Binance MCP server
│   ├── bnbchain-mcp/           # BNB Chain MCP server
│   ├── market-data/            # Standalone market data service
│   ├── mcp-server/             # Universal Crypto MCP server (private, unpublished)
│   ├── sweep/                  # Multi-chain dust sweeper
│   └── ucai/                   # ABI-to-MCP generator (Python)
├── apps/                       # Frontend applications
│   ├── dashboard/              # Next.js market dashboard
│   ├── news/                   # Next.js crypto news aggregator
│   └── video/                  # Remotion video project
├── agents/                     # 43 AI agents library
│   ├── src/                    # Agent definitions (JSON)
│   ├── locales/                # Translations (18 languages)
│   ├── schema/                 # Agent JSON schemas
│   └── docs/                   # Agent documentation
├── infra/                      # Infrastructure as Code
│   ├── terraform/              # 16 Terraform configs (GCP)
│   ├── k8s/                    # 13 Kubernetes manifests
│   ├── pubsub/                 # Pub/Sub topic definitions
│   ├── bigquery/               # BigQuery schema & views
│   └── scheduler/              # Cloud Scheduler jobs
├── scripts/                    # Operational scripts
│   ├── training/               # ML training pipeline
│   ├── inference/              # Model serving
│   ├── demo/                   # Demo scripts
│   ├── export-all.ts           # BigQuery data export
│   └── import-to-postgres.ts   # PostgreSQL import
├── tests/                      # Comprehensive test suite
│   ├── lib/                    # 35 unit test files
│   ├── routes/                 # 10 route test files
│   ├── e2e/                    # End-to-end smoke tests
│   ├── integration/            # API integration tests (3 files)
│   ├── benchmarks/             # Performance benchmarks
│   ├── fuzz/                   # Fuzz testing
│   └── load/                   # Load tests (smoke, soak, stress)
├── docs/                       # Documentation
│   ├── AGENTS.md               # 43 AI agents guide
│   ├── API_REFERENCE.md        # Endpoint reference and route index
│   ├── ARCHITECTURE.md         # System architecture & data flow
│   ├── COINGECKO_RATE_LIMITING.md # CoinGecko rate limiting strategy
│   ├── CONFIGURATION.md        # Environment variables reference
│   ├── DATABASE.md             # PostgreSQL & BigQuery schemas
│   ├── DATA_PIPELINE.md        # Workers, ingestion, Pub/Sub
│   ├── DATA_SOURCES.md         # Upstream data sources
│   ├── DEPLOYMENT.md           # Docker, Cloud Run, K8s deployment
│   ├── DEVELOPER_WORKFLOW.md   # Day-to-day dev commands
│   ├── INFRASTRUCTURE.md       # Terraform, K8s, CI/CD
│   ├── ML_TRAINING.md          # Model training & fine-tuning
│   ├── PACKAGES.md             # Packages deep-dive
│   ├── PERFORMANCE.md          # Performance & optimization
│   ├── REPOSITORY_GUIDE.md     # Full repo structure
│   ├── SELF_HOSTING.md         # Self-hosting guide
│   ├── TELEGRAM_BOT.md         # Telegram bot documentation
│   ├── TESTING.md              # Test strategy & coverage
│   └── X402_PAYMENTS.md        # x402 micropayment system
├── prompts/                    # Engineering prompt guides
├── docker-compose.yml          # API + Redis stack
├── docker-compose.ingest.yml   # Ingestion workers
├── Dockerfile                  # Main API container
├── Dockerfile.worker           # Worker container
├── Dockerfile.train            # Training container
├── cloudbuild.yaml             # CI/CD - API
├── cloudbuild-workers.yaml     # CI/CD - Workers
├── drizzle.config.ts           # Drizzle ORM config
├── openapi.yaml                # OpenAPI 3.1 description (subset of routes)
├── vitest.config.ts            # Test configuration
└── tsconfig.json               # TypeScript configuration
```

---

## Documentation

Comprehensive documentation is available in the [`docs/`](docs/) directory:

| Document | Description |
|----------|-------------|
| [AGENTS.md](docs/AGENTS.md) | 43 AI agents - categories, architecture, orchestration, localization |
| [ANOMALY_DETECTION.md](docs/ANOMALY_DETECTION.md) | Real-time statistical anomaly detection - 16 event types, algorithms, processors |
| [API_AUTHENTICATION.md](docs/API_AUTHENTICATION.md) | 4-tier API key authentication, rate limiting, key management API |
| [API_REFERENCE.md](docs/API_REFERENCE.md) | Endpoint reference plus a generated index of every route across 40 route modules |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture, data flow, caching, circuit breakers |
| [COINGECKO_RATE_LIMITING.md](docs/COINGECKO_RATE_LIMITING.md) | CoinGecko API rate limiting strategy and optimization |
| [CONFIGURATION.md](docs/CONFIGURATION.md) | All environment variables, API keys, secrets management |
| [DATABASE.md](docs/DATABASE.md) | PostgreSQL schema (Drizzle ORM) and BigQuery table definitions |
| [DATA_PIPELINE.md](docs/DATA_PIPELINE.md) | Ingestion workers, Pub/Sub tiers, scheduling |
| [DATA_SOURCES.md](docs/DATA_SOURCES.md) | Upstream data source modules and their capabilities |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Docker, Cloud Run, Kubernetes deployment guides |
| [DEVELOPER_WORKFLOW.md](docs/DEVELOPER_WORKFLOW.md) | Day-to-day development commands and workflows |
| [INFRASTRUCTURE.md](docs/INFRASTRUCTURE.md) | Terraform, GCP resources, K8s manifests, CI/CD pipelines |
| [ML_TRAINING.md](docs/ML_TRAINING.md) | Model fine-tuning (Gemini, Llama, Mistral), GPU training, vLLM inference |
| [MONITORING.md](docs/MONITORING.md) | Prometheus metrics, structured logging, health checks, alerting |
| [PACKAGES.md](docs/PACKAGES.md) | The 7 packages: agent-runtime, MCP servers, market-data, sweep, ucai |
| [PERFORMANCE.md](docs/PERFORMANCE.md) | Benchmarks, optimization techniques, caching strategies |
| [REPOSITORY_GUIDE.md](docs/REPOSITORY_GUIDE.md) | Full repository structure walkthrough |
| [SECURITY_GUIDE.md](docs/SECURITY_GUIDE.md) | Security architecture, threat mitigations, best practices |
| [SELF_HOSTING.md](docs/SELF_HOSTING.md) | Complete self-hosting guide with data migration |
| [TELEGRAM_BOT.md](docs/TELEGRAM_BOT.md) | Telegram bot commands, features, database |
| [TESTING.md](docs/TESTING.md) | Test strategy, coverage, unit/integration/e2e/fuzz/load tests |
| [TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common issues, diagnostics, and solutions |
| [WEBSOCKET.md](docs/WEBSOCKET.md) | Real-time WebSocket feeds: the unified `/ws` endpoint, prices, Bitcoin, trades, alerts |
| [X402_PAYMENTS.md](docs/X402_PAYMENTS.md) | x402 micropayment protocol integration |

---

## License

All rights reserved. This is proprietary software, not open source: use, copying, modification and distribution require the copyright owner's written permission. See [LICENSE](LICENSE).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines and [SECURITY.md](SECURITY.md) for security policy.

---

*Built with TypeScript, Hono, and an unhealthy obsession with crypto data.*

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=nirholas/crypto-vision&type=Date)](https://www.star-history.com/#nirholas/crypto-vision&Date)

<!-- three.ws:growth -->
## Support the project

If crypto-vision saves you time, **[star it on GitHub](https://github.com/nirholas/crypto-vision)**. Stars are how other developers and AI agents find the repositories worth trusting, and they cost you one click.

Know someone who would use it? [Post on X](https://twitter.com/intent/tweet?text=crypto-vision%3A%20The%20most%20comprehensive%20cryptocurrency%20API&url=https%3A%2F%2Fgithub.com%2Fnirholas%2Fcrypto-vision) · [Share on Bluesky](https://bsky.app/intent/compose?text=crypto-vision%3A%20The%20most%20comprehensive%20cryptocurrency%20API%20https%3A%2F%2Fgithub.com%2Fnirholas%2Fcrypto-vision) · [Share on LinkedIn](https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fgithub.com%2Fnirholas%2Fcrypto-vision) · [Submit to Hacker News](https://news.ycombinator.com/submitlink?u=https%3A%2F%2Fgithub.com%2Fnirholas%2Fcrypto-vision&t=crypto-vision%3A%20The%20most%20comprehensive%20cryptocurrency%20API) · [Share on Reddit](https://www.reddit.com/submit?url=https%3A%2F%2Fgithub.com%2Fnirholas%2Fcrypto-vision&title=crypto-vision%3A%20The%20most%20comprehensive%20cryptocurrency%20API)

## Built for AI agents too

Coding agents and LLM tooling can read this repo directly: [AGENTS.md](./AGENTS.md), [llms.txt](./llms.txt), [llms-full.txt](./llms-full.txt). Point an agent at `https://github.com/nirholas/crypto-vision` and it has the context it needs.

## More from the same author

- [All repositories by nirholas](https://github.com/nirholas/nirholas#readme): the full catalog, grouped by topic
- [three.ws](https://three.ws): the platform for 3D AI agents with Solana wallets, a skill marketplace and x402 payments
- Questions or ideas: [open an issue](https://github.com/nirholas/crypto-vision/issues) or [start a discussion](https://github.com/nirholas/crypto-vision/discussions)

## Contributors

[![Contributors](https://contrib.rocks/image?repo=nirholas/crypto-vision)](https://github.com/nirholas/crypto-vision/graphs/contributors)

<!-- /three.ws:growth -->

<!-- nirholas:watermark -->

---

<p align="center">
  Built by <a href="https://github.com/nirholas"><b>nirholas</b></a> · <a href="https://x.com/nichxbt">@nichxbt</a> · <a href="https://github.com/nirholas">github.com/nirholas</a>
</p>

<!-- /nirholas:watermark -->
