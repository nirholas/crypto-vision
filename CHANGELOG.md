# Changelog

All notable changes to the Crypto Vision platform are documented in this file.

This project adheres to [Semantic Versioning](https://semver.org/).

---

## [Unreleased]

### Fixed

- **`.env` is now loaded at startup.** The quick start said to copy `.env.example` to `.env` and edit it, but nothing read the file, so every key in it was ignored by `npm run dev` and `npm start`. The server now loads `.env` from the working directory before any other module. Variables already set in the environment take precedence and blank entries are skipped.
- **The Docker images start again.** Since 0.1.2 every dependency lives under `devDependencies`, but the final stage of `Dockerfile` and `Dockerfile.worker` still ran `npm ci --omit=dev`, which installed nothing: the container exited with `ERR_MODULE_NOT_FOUND` for `@hono/node-server` as soon as it started. Both final stages now install with `--include=dev`. `Dockerfile.worker` also copies `tsconfig.build.json`, without which its build stage could not compile.
- **AI agents load when the server runs from the compiled build.** `npm start` and the Docker image looked for the agent definitions in `dist/agents/src`, which does not exist, logged "Failed to load agents directory" and served an empty `/api/agents`. The loaders now find `agents/src` from either layout.
- **`/api/news` no longer hangs on a stalled feed.** The per-feed timeout was cancelled as soon as response headers arrived, so a feed that stalled while sending its body was never abandoned and every later request waited on it until the 30s request timeout (504). The timeout now covers the whole fetch in both news adapters. The 145-feed aggregation also has a 15 second budget: when upstreams are slow it returns the feeds that answered (cached for 30s instead of 5 minutes) rather than nothing.
- **`GET /api/aggregate/prices/:ids` includes the CoinGecko price.** The route takes ticker symbols (`BTC,ETH`) but handed them to CoinGecko as if they were coin ids, so the `coingecko` field was never populated and the average came from the other sources only. Symbols are now resolved to coin ids first.
- **`GET /api/governance/active` returns `count`.** It read `.length` of an object keyed by DAO, which is undefined and was dropped from the JSON. It is now the total number of active proposals.
- **`POST /api/portfolio/value` and `/api/portfolio/diversification` accept the documented body.** `docs/API_REFERENCE.md` and every other portfolio endpoint use `{ "coinId": "bitcoin", "amount": 1 }`, but these two rejected it with 400 and required `id`. They now accept `coinId`, and still accept `id`.
- **`npm run lint` exits 0 again** (two `Function` type errors in the WebSocket tests).
- **`.env.example` no longer enables Redis and PostgreSQL by default.** `REDIS_URL` and `DATABASE_URL` are commented out, so a verbatim copy does not point the server at services that are not running (which made `/health` answer 503 "degraded").

### Changed

- **README commands and environment variables now match the code.** The script table listed twelve `npm run` scripts that do not exist (`test:coverage`, `db:*`, `export:all`, `export:embeddings`, `import:postgres`, `worker:*`, `workers`); it now lists the real ones and the direct `npx drizzle-kit` / `npx tsx src/workers/...` commands. The environment tables documented names the server never reads (`SECTBOT_ENABLED`, `BOT_TOKEN`, `API_KEY_PUBLIC`, `GCP_BIGQUERY_DATASET` and others) and now list the variables in `src/lib/env.ts` (`CRYPTO_VISION_ENABLED`, `TELEGRAM_BOT_TOKEN`, `API_KEYS`, `BQ_DATASET`).
- **API documentation matches the routes the server registers.** `docs/API_REFERENCE.md` documented 85 endpoints that no route serves (invented analytics, ecosystem, whale, staking and similar paths) and used the wrong base URL, auth and error format. It is rebuilt from the 471 registered routes and ends with a generated route index. `docs/API_AUTHENTICATION.md` no longer describes a `?api_key=` query parameter, tier-gated features or `/api/keys` list and delete endpoints that do not exist. `docs/WEBSOCKET.md`, `docs/PACKAGES.md`, `docs/X402_PAYMENTS.md` and `openapi.yaml` stop presenting `cryptocurrency.cv` (a different project) or a missing `pump-agent-swarm` package as part of this API, and the README, `llms.txt`, `llms-full.txt` and `AGENTS.md` carry the corrected counts and the proprietary license wording.

### Added

- **Comprehensive documentation suite** - 25+ documentation files covering architecture, API reference, security, monitoring, troubleshooting, and all subsystems

---

## [0.1.0] - 2025-12-01

### Core Platform
- **Hono HTTP server** with 14 middleware layers (security headers, compression, CORS, rate limiting, auth, timeouts, ETag, request logging, Prometheus metrics, body limits, request ID, timing, response envelope, global error handler)
- **39 route modules** covering 200+ endpoints across 35+ domains
- **37 data source adapters** - CoinGecko, DeFiLlama, Binance, Bybit, OKX, BitMEX, Mempool.space, L2Beat, DexScreener, CoinCap, CoinLore, GoPlusLabs, Etherscan, Alternative.me, and more
- **Two-tier cache** - LRU in-memory (200K entries) + Redis L2 with stampede protection, stale-while-revalidate, and batch eviction
- **Per-host circuit breakers** - 5-failure threshold, 30s reset, exponential backoff with jitter, per-host concurrency limiting
- **Bounded concurrency queues** - AI queue (10 concurrent / 500 max), heavy fetch queue (20 concurrent)
- **Multi-source fallback** with automatic circuit-broken source skipping and degraded route tracking
- **Response envelope** wrapping all API responses in `{ success, data, meta }` format with source attribution
- **26 structured error codes** with HTTP status mapping and production error redaction

### AI & Search
- **7-provider AI fallback chain** - Vertex AI (fine-tuned), Groq, self-hosted vLLM, Gemini, OpenAI, Anthropic, OpenRouter
- **RAG pipeline** - Retrieval-Augmented Generation with configurable top-K, context length, and similarity threshold
- **Embeddings** - Vertex AI (`text-embedding-005`, 768d) and OpenAI (`text-embedding-3-small`, 1536d) with 24h caching
- **Vector store** - BigQuery IVF index (production) and in-memory cosine similarity (development)
- **Unified search** - Intent detection → multi-source search → merge/deduplicate/rank → suggestions

### Real-Time
- **4 WebSocket topics** - Prices (CoinCap, 5Hz throttled), Bitcoin (Mempool.space), DEX trades (DexScreener), Anomaly alerts
- **Redis Pub/Sub** fan-out for multi-instance deployments
- **Automatic reconnection** with exponential backoff and heartbeat/ping-pong

### Anomaly Detection
- **16 anomaly types** - Price spikes/crashes, volume surges/drops, TVL drains, gas spikes, whale movements, stablecoin depegs, funding rates, open interest, exchange flows, correlation breaks, volatility
- **Modified Z-Score (MAD)** for outlier-robust detection
- **EWMA trending** with configurable decay factor
- **Per-type cooldowns** to prevent alert fatigue
- **SSE streaming** and WebSocket broadcast for real-time alerts
- **State persistence** for crash recovery

### Authentication & Security
- **4-tier API authentication** - Public (30 rpm), Basic (200 rpm), Pro (2K rpm), Enterprise (10K rpm)
- **Sliding-window rate limiting** with Redis Lua script + in-memory fallback
- **Dynamic key management** via admin API (create/delete/list)
- **Security headers** - HSTS, CSP, X-Frame-Options, X-Content-Type-Options
- **Timing-safe comparison** for API key validation
- **Input validation** via Zod schemas on all endpoints

### Telegram Bot
- **30+ commands** - `/price`, `/portfolio`, `/alert`, `/news`, `/defi`, `/ai`, etc.
- **Portfolio tracking** with P&L, allocation, and performance analytics
- **Price alerts** with configurable thresholds
- **AI-powered analysis** for any cryptocurrency
- **PostgreSQL persistence** via Drizzle ORM
- **Grammy framework** with session management

### Data Pipeline
- **Worker-based ingestion** - IngestionWorker base class with dual-write (BigQuery + Pub/Sub)
- **18 BigQuery tables** and **7 materialized views**
- **5-tier Pub/Sub** - real-time (30s), standard (5m), batch (1h), daily, weekly
- **Exponential backoff** on worker failures (up to 16× multiplier)
- **Graceful shutdown** with SIGTERM/SIGINT handling

### Observability
- **Prometheus metrics** - HTTP, upstream, cache, queue, circuit breaker, WebSocket metrics at `/metrics`
- **Structured JSON logging** via Pino with slow request warnings (>5s)
- **Health endpoint** with comprehensive system status at `/health`
- **Server-Timing header** on all responses

### Infrastructure
- **Docker** - Multi-stage builds for API, workers, and training
- **Docker Compose** - Full local development stack with Redis, PostgreSQL, workers
- **Kubernetes** - Production manifests for GKE deployment
- **Terraform** - GCP infrastructure as code (Cloud Run, BigQuery, Pub/Sub, Scheduler, Artifact Registry)
- **Cloud Build** - CI/CD pipelines for API and workers

### Packages

- **@nirholas/market-data** - Unified market data SDK
- **@nirholas/agent-runtime** - AI agent execution runtime
- **@nirholas/mcp-server** - Model Context Protocol server
- **@nirholas/binance-mcp** - Binance MCP integration
- **@nirholas/bnbchain-mcp** - BNB Chain MCP integration
- **@nirholas/sweep** - Code sweep utilities
- **@nirholas/ucai** - Universal Crypto AI interface

### Apps
- **Dashboard** - Next.js analytics dashboard
- **News** - Crypto news aggregator
- **Video** - Video content platform

### Agents
- **100+ AI agents** - Specialized crypto analysis agents with i18n support (9 languages)
- **Agent marketplace** - Registry with manifest, templates, and documentation
- **MCP integration** - Agents accessible via Model Context Protocol

### Testing
- **Vitest** unit and integration tests
- **E2E tests** with real API integration
- **Load tests** and benchmarks
- **Fuzz testing** for input validation
- **OpenAPI-driven route tests**
