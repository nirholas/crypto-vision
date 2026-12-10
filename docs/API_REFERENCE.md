# API Reference

> Endpoint reference for the Crypto Vision API. A generated index of every route in the code is at the end of this file ([Route index](#route-index)). A partial OpenAPI 3.1 description (44 paths) is in [`openapi.yaml`](../openapi.yaml). A running server lists its endpoints at `GET /api`.

## Base URL

```
Development: http://localhost:8080
```

You run this server yourself; the repository does not deploy a public instance. `https://cryptocurrency.cv` is a different project and does not serve these routes. Behind your own domain, use that origin instead.

## Authentication

Authentication is optional. Requests without a key run on the `public` tier. Send a configured key in either header:

```
X-API-Key: your-key-here
Authorization: Bearer your-key-here
```

There is no query-string key. Keys are configured with the `API_KEYS` environment variable (`key1:basic,key2:pro,key3:enterprise`). Admin endpoints require a key from `ADMIN_API_KEYS`. See [API_AUTHENTICATION.md](API_AUTHENTICATION.md).

## Response Format

Successful `/api/*` JSON responses are wrapped in an envelope. `meta` is added by the `responseEnvelope` middleware (`src/lib/response-envelope.ts`); when a handler already returns a `data` field, `meta` is merged in beside it and the other fields are kept.

```json
{
  "data": { "bitcoin": { "usd": 48211, "usd_24h_change": -0.3611330714209847 } },
  "timestamp": "2026-12-10T08:35:52.051Z",
  "meta": { "cached": false, "latencyMs": 159, "source": "coingecko" }
}
```

Error responses are not wrapped:

```json
{
  "error": "No route matches GET /api/nope",
  "code": "NOT_FOUND",
  "timestamp": "2026-12-10T08:39:16.400Z"
}
```

Some errors add `retryAfter` (seconds), `validationErrors`, `suggestion` or `docsUrl`. `/api` and `/api/ready` are not wrapped.

## Rate Limiting

Limits apply per API key, or per client IP when no key is sent. The tier decides the limit per 60-second window (`src/lib/auth.ts`):

| Tier | Requests per minute |
|---|---:|
| `public` (no key) | 30 |
| `basic` | 200 |
| `pro` | 2,000 |
| `enterprise` | 10,000 |

Redis-backed when `REDIS_URL` is set, in-memory otherwise. Response headers:

```
X-RateLimit-Limit: 30
X-RateLimit-Remaining: 29
X-RateLimit-Reset: 1709510460
X-RateLimit-Tier: public
```

Over the limit the server returns `429` with a `Retry-After` header and `{ "error": "RATE_LIMIT_EXCEEDED", "message": "...", "retryAfter": 12 }`.

---

## Meta Endpoints

### `GET /`

API root with version info and links.

### `GET /health`

Health check with system diagnostics. HTTP 200 with `"status": "healthy"`, or HTTP 503 with `"status": "degraded"` when Redis is unreachable, an upstream circuit breaker is open or routes are running on fallback data.

**Response (abridged):**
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

### `GET /api`

JSON directory of the available endpoints with short descriptions.

### `GET /api/ready`

Readiness probe. Returns 200 when ready, 503 when not.

### `GET /metrics`

Prometheus-format metrics (request counts, latencies, error rates, cache stats).

---

## Market Data

### `GET /api/coins`

Top coins ranked by market cap.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `vs_currency` | string | `usd` | Target currency |
| `per_page` | number | `100` | Results per page (max 250) |
| `page` | number | `1` | Page number |
| `sparkline` | boolean | `false` | Include 7-day sparkline |
| `price_change_percentage` | string | - | Comma-separated: `1h,24h,7d,14d,30d,200d,1y` |

### `GET /api/coin/:id`

Detailed coin information.

| Parameter | Type | Description |
|---|---|---|
| `id` | path | CoinGecko coin ID (e.g., `bitcoin`, `ethereum`) |

**Response includes:** description, links, market data, developer stats, community data, tickers.

### `GET /api/price`

Quick price lookup for multiple coins.

| Parameter | Type | Description |
|---|---|---|
| `ids` | string | Comma-separated coin IDs: `bitcoin,ethereum,solana` |
| `vs_currencies` | string | Comma-separated currencies: `usd,eur,btc` |

### `GET /api/trending`

Currently trending coins on CoinGecko. No parameters.

### `GET /api/global`

Global cryptocurrency market statistics. No parameters.

**Response includes:** total market cap, 24h volume, BTC/ETH dominance, active coins count.

### `GET /api/chart/:id`

Price chart data for a coin.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `id` | path | - | Coin ID |
| `days` | number | `7` | Chart duration (1, 7, 14, 30, 90, 180, 365, max) |
| `interval` | string | - | `daily` or auto-selected |
| `vs_currency` | string | `usd` | Target currency |

### `GET /api/ohlc/:id`

OHLC candlestick data.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `id` | path | - | Coin ID |
| `days` | number | `7` | Options: 1, 7, 14, 30, 90, 180, 365 |
| `vs_currency` | string | `usd` | Target currency |

### `GET /api/exchanges`

Exchange rankings by trust score.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `per_page` | number | `100` | Results per page (max 250) |
| `page` | number | `1` | Page number |

### `GET /api/categories`

Coin categories with aggregated market data. No parameters.

### `GET /api/fear-greed`

Crypto Fear & Greed Index.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `1` | Number of data points (max 30) |

**Response:**
```json
{
  "value": 75,
  "value_classification": "Greed",
  "timestamp": "1709510400"
}
```

### `GET /api/dex/search`

DEX pair search via DexScreener.

| Parameter | Type | Description |
|---|---|---|
| `q` | string | Search query (token name, symbol, or address) |

---

## DeFi

### `GET /api/defi/protocols`

Top DeFi protocols ranked by TVL.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `100` | Max results |
| `chain` | string | - | Filter by chain (e.g., `Ethereum`, `Solana`) |
| `category` | string | - | Filter by category (e.g., `Dexes`, `Lending`) |

### `GET /api/defi/protocol/:slug`

Protocol detail with per-chain TVL breakdown and 90-day TVL history.

| Parameter | Type | Description |
|---|---|---|
| `slug` | path | Protocol slug (e.g., `aave`, `uniswap`) |

### `GET /api/defi/chains`

All chains ranked by TVL. No parameters.

### `GET /api/defi/chain/:name`

Chain TVL history (last 365 days).

| Parameter | Type | Description |
|---|---|---|
| `name` | path | Chain name (e.g., `Ethereum`, `Solana`) |

### `GET /api/defi/yields`

Yield pools sorted by APY.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `100` | Max results |
| `chain` | string | - | Filter by chain |
| `project` | string | - | Filter by project slug |
| `stablecoin` | boolean | - | Stablecoin pools only |
| `min_tvl` | number | - | Minimum TVL in USD |
| `min_apy` | number | - | Minimum APY percentage |

### `GET /api/defi/stablecoins`

Stablecoins sorted by circulating supply. No parameters.

### `GET /api/defi/dex-volumes`

Top 50 DEXs by volume. No parameters.

### `GET /api/defi/fees`

Top 50 protocols by fees/revenue. No parameters.

### `GET /api/defi/bridges`

Cross-chain bridge volumes. No parameters.

### `GET /api/defi/raises`

Recent crypto funding rounds.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `50` | Max results (max 200) |

---

## News

### `GET /api/news`

Latest crypto news from 12+ RSS sources.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `20` | Results per page |
| `source` | string | - | Filter by source |
| `category` | string | - | Filter by category |
| `page` | number | `1` | Page number |

### `GET /api/news/search`

Full-text news search.

| Parameter | Type | Description |
|---|---|---|
| `q` | string | Search query |
| `limit` | number | Max results (default 20) |

### `GET /api/news/bitcoin`

Bitcoin-specific news. No parameters.

### `GET /api/news/defi`

DeFi-specific news. No parameters.

### `GET /api/news/breaking`

Breaking news from the last 2 hours. No parameters.

### `GET /api/news/trending`

Trending stories based on cross-source frequency. No parameters.

### `GET /api/news/sources`

Available RSS feed sources and their status. No parameters.

---

## On-Chain

### `GET /api/onchain/gas`

Multi-chain gas prices (Bitcoin, EVM chains).

### `GET /api/onchain/bitcoin/fees`

Bitcoin fee estimates in sat/vB for different confirmation targets.

### `GET /api/onchain/bitcoin/stats`

Bitcoin network statistics (hashrate, difficulty, block height, mempool).

### `GET /api/onchain/token/:address`

Token information by contract address with DEX pair data.

| Parameter | Type | Description |
|---|---|---|
| `address` | path | Token contract address |

### `GET /api/onchain/prices`

Multi-chain token prices via DeFiLlama.

| Parameter | Type | Description |
|---|---|---|
| `coins` | string | Comma-separated `chain:address` pairs (e.g., `ethereum:0x...`) |

---

## AI Intelligence

Requires at least one LLM API key configured. Providers tried in order: Groq → Gemini → OpenAI → Anthropic → OpenRouter.

### `GET /api/ai/sentiment/:coin`

AI-powered sentiment analysis for a specific coin. Cached 5 minutes.

| Parameter | Type | Description |
|---|---|---|
| `coin` | path | Coin name or symbol (e.g., `bitcoin`, `ETH`) |

**Response:**
```json
{
  "coin": "bitcoin",
  "sentiment": "bullish",
  "confidence": 0.82,
  "summary": "...",
  "factors": ["...", "..."],
  "recommendation": "hold",
  "analyzedAt": "2026-03-04T00:00:00.000Z"
}
```

### `GET /api/ai/digest`

Daily market digest. Cached 15 minutes.

### `GET /api/ai/signals`

AI trading signals. Cached 10 minutes.

### `POST /api/ai/ask`

Free-form crypto Q&A with live market context enrichment.

**Request body:**
```json
{
  "question": "Should I buy Solana right now?",
  "context": "optional additional context"
}
```

---

## Search

### `GET /api/search`

Basic search across coins, protocols, and news.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `q` | string | - | Search query |
| `limit` | number | `10` | Max results |
| `type` | string[] | - | Filter by type: `coin`, `protocol`, `news` |

### `GET /api/search/smart`

AI-powered semantic search with intent classification.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `q` | string | - | Natural language query |
| `limit` | number | `10` | Max results |
| `threshold` | number | `0.7` | Similarity threshold (0-1) |

### `GET /api/search/nlq`

Natural language query with RAG retrieval. Uses embeddings + LLM to answer complex questions.

| Parameter | Type | Description |
|---|---|---|
| `q` | string | Natural language question |

### `GET /api/search/suggest`

Autocomplete suggestions.

| Parameter | Type | Description |
|---|---|---|
| `q` | string | Partial query (min 2 chars) |

---

## Bitcoin

Endpoints for Bitcoin network data, on-chain analytics, and market models.

### `GET /api/bitcoin/overview`

Aggregated Bitcoin overview combining price, on-chain metrics, mining data, mempool stats, and market dominance in a single call.

### `GET /api/bitcoin/price`

BTC price from multiple sources (blockchain.info + CoinGecko) for cross-validation.

### `GET /api/bitcoin/metrics`

On-chain metrics: active addresses, hash rate, transaction count, block height.

### `GET /api/bitcoin/mining`

Mining statistics: hashrate, difficulty, pool distribution, block reward, miner revenue.

### `GET /api/bitcoin/mempool`

Mempool analysis: pending transaction count, size in bytes, fee estimates by priority, fee histogram.

### `GET /api/bitcoin/fees`

Fee estimates in sat/vB for different confirmation targets.

**Response:**
```json
{
  "fastest": 45,
  "halfHour": 38,
  "hour": 25,
  "economy": 12,
  "minimum": 5
}
```

### `GET /api/bitcoin/address/:address`

Address balance and transaction history.

| Parameter | Type | Description |
|---|---|---|
| `address` | path | Bitcoin address (26-90 characters) |

### `GET /api/bitcoin/tx/:txid`

Transaction detail: inputs, outputs, fee, size, confirmations.

| Parameter | Type | Description |
|---|---|---|
| `txid` | path | Transaction ID (64-character hex string) |

### `GET /api/bitcoin/block/:height`

Block detail by height or hash.

| Parameter | Type | Description |
|---|---|---|
| `height` | path | Block height (non-negative integer) or block hash (64-char hex) |

**Response includes:** version, timestamp, transaction count, size, weight, difficulty, nonce.

### `GET /api/bitcoin/blocks/latest`

List of most recent blocks.

### `GET /api/bitcoin/halving`

Next halving countdown: blocks remaining, estimated date, reward schedule, previous halvings.

### `GET /api/bitcoin/supply`

Supply breakdown: total mined, circulating, max supply (21M), estimated lost, current inflation rate.

### `GET /api/bitcoin/utxo-stats`

UTXO set statistics (estimated from blockchain.info).

### `GET /api/bitcoin/lightning`

Lightning Network statistics: node count, channel count, total capacity, average fee rates, Tor node percentage.

### `GET /api/bitcoin/dominance`

BTC and ETH dominance percentages, with total market cap and volume.

### `GET /api/bitcoin/stock-to-flow`

Stock-to-Flow model: current S2F ratio, model price, deviation, comparison to gold and silver.

### `GET /api/bitcoin/rainbow`

Rainbow chart price bands with current band classification (e.g., "Accumulate", "HODL", "Bubble").

### `GET /api/bitcoin/hodl-waves`

HODL waves - UTXO age distribution showing holder behavior across time bands.

### `GET /api/bitcoin/exchange-balance`

Estimated BTC held on exchanges vs off-exchange (cold storage).

### `GET /api/bitcoin/whale-holdings`

Top BTC holder distribution tiers: shrimp (<1 BTC), crab, fish, dolphin, whale, mega whale (>10K BTC).

### `GET /api/bitcoin/stats`

Legacy endpoint. Network stats from blockchain.info.

### `GET /api/bitcoin/difficulty`

Legacy endpoint. Difficulty adjustment progress and estimated next retarget.

### `GET /api/bitcoin/block-height`

Legacy endpoint. Latest block height.

---

## CEX (Centralized Exchanges)

Endpoints for centralized exchange data from Binance.

### `GET /api/cex/tickers`

All 24h tickers sorted by quote volume.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `quote` | string | - | Filter by quote asset (`USDT`, `BTC`, `ETH`) |
| `limit` | number | `100` | Max results (max 500) |

### `GET /api/cex/ticker/:symbol`

Single 24h ticker with price, change, OHLC, volume, bid/ask spread.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Trading pair (e.g., `BTCUSDT`) |

### `GET /api/cex/price/:symbol`

Current price for a single trading pair.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Trading pair (e.g., `ETHUSDT`) |

### `GET /api/cex/prices`

All current prices.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `quote` | string | - | Filter by quote asset |
| `limit` | number | `200` | Max results (max 2000) |

### `GET /api/cex/orderbook/:symbol`

Order book depth (bids + asks).

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | path | - | Trading pair |
| `limit` | number | `20` | Depth levels (max 1000) |

### `GET /api/cex/trades/:symbol`

Recent trades with price, quantity, time, and side.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | path | - | Trading pair |
| `limit` | number | `50` | Number of trades (max 1000) |

### `GET /api/cex/klines/:symbol`

Candlestick / OHLCV data.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | path | - | Trading pair |
| `interval` | string | `1h` | Candle interval (e.g., `1m`, `5m`, `15m`, `1h`, `4h`, `1d`) |
| `limit` | number | `100` | Number of candles (max 1000) |

### `GET /api/cex/pairs`

Available trading pairs from exchange info.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `quote` | string | - | Filter by quote asset |
| `status` | string | `TRADING` | Filter by status |

### `GET /api/cex/book-ticker`

Best bid/ask prices with spread calculation.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | query | Specific symbol (optional) |
| `quote` | query | Filter by quote asset (optional) |

### `GET /api/cex/mini-ticker`

Lightweight 24h ticker (faster response than full ticker).

| Parameter | Type | Description |
|---|---|---|
| `quote` | query | Filter by quote asset (optional) |

### `GET /api/cex/avg-price/:symbol`

5-minute weighted average price.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Trading pair |

---

## Derivatives

Endpoints for derivatives data from CoinGlass. Feeds the anomaly detection engine.

### `GET /api/derivatives/funding`

Funding rates across all exchanges. Also triggers anomaly detection analysis.

### `GET /api/derivatives/funding/:symbol`

Funding rate for a specific symbol broken down by exchange.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Uppercase symbol (e.g., `BTC`, `ETH`) |

### `GET /api/derivatives/oi`

Open interest overview sorted by OI descending. Triggers anomaly detection.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `50` | Max results (max 200) |

### `GET /api/derivatives/oi/:symbol`

Open interest breakdown by exchange for a specific symbol.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Uppercase symbol |

### `GET /api/derivatives/liquidations`

Liquidation data (long/short, 1h/4h/12h/24h windows) sorted by total 24h liquidations.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `50` | Max results (max 200) |

### `GET /api/derivatives/long-short/:symbol`

Long/short ratio history for a symbol.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | path | - | Uppercase symbol |
| `interval` | string | `h1` | Time interval |

---

## Perpetuals

Endpoints for cross-exchange perpetual futures data (Bybit, OKX, Hyperliquid, dYdX, Deribit).

### `GET /api/perps/overview`

Multi-exchange perpetual market overview aggregating data from Bybit, OKX, Hyperliquid, and dYdX.

### `GET /api/perps/funding`

Top 50 cross-exchange funding rates sorted by absolute rate.

### `GET /api/perps/funding/:symbol`

Funding rate history for one asset across all supported exchanges.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Uppercase symbol (e.g., `BTC`) |

### `GET /api/perps/oi`

Open interest overview from Bybit + OKX.

### `GET /api/perps/oi/:symbol`

Open interest for one asset across Bybit, OKX, and dYdX.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Uppercase symbol |

### `GET /api/perps/markets`

Hyperliquid perpetual markets listing.

### `GET /api/perps/markets/dydx`

dYdX perpetual markets listing.

### `GET /api/perps/markets/bybit`

Bybit linear perpetual markets listing.

### `GET /api/perps/markets/okx`

OKX swap markets listing.

### `GET /api/perps/orderbook/:exchange/:symbol`

Order book from a specific exchange.

| Parameter | Type | Description |
|---|---|---|
| `exchange` | path | `bybit`, `okx`, `dydx`, or `deribit` |
| `symbol` | path | Uppercase symbol |

### `GET /api/perps/trades/:exchange/:symbol`

Recent trades from a specific exchange.

| Parameter | Type | Description |
|---|---|---|
| `exchange` | path | `bybit`, `dydx`, or `hyperliquid` |
| `symbol` | path | Uppercase symbol |

### `GET /api/perps/klines/:exchange/:symbol`

Candlestick data from a specific exchange.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `exchange` | path | - | `bybit`, `okx`, or `dydx` |
| `symbol` | path | - | Uppercase symbol |
| `interval` | string | `60` | Candle interval |
| `limit` | number | `100` | Number of candles |

### `GET /api/perps/options/:currency`

Deribit options instruments, book summary, and volatility index.

| Parameter | Type | Description |
|---|---|---|
| `currency` | path | Uppercase currency (`BTC`, `ETH`) |

### `GET /api/perps/volatility/:currency`

Deribit implied + historical volatility.

| Parameter | Type | Description |
|---|---|---|
| `currency` | path | Uppercase currency |

### `GET /api/perps/dydx/sparklines`

dYdX market sparklines.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `period` | string | `ONE_DAY` | Sparkline period |

### `GET /api/perps/hl/user/:address`

Hyperliquid user positions and open orders.

| Parameter | Type | Description |
|---|---|---|
| `address` | path | User wallet address |

### `GET /api/perps/hl/mids`

Hyperliquid all mid prices.

### `GET /api/perps/hl/stats`

Hyperliquid L1 stats.

### `GET /api/perps/deribit/currencies`

Deribit available currencies.

---

## DEX

Endpoints for decentralized exchange pool data from GeckoTerminal.

### `GET /api/dex/networks`

List of supported DEX networks.

### `GET /api/dex/trending-pools`

Trending DEX pools across all chains.

### `GET /api/dex/trending-pools/:network`

Trending pools on a specific network.

| Parameter | Type | Description |
|---|---|---|
| `network` | path | Chain slug (e.g., `eth`, `solana`, `base`) |

### `GET /api/dex/new-pools`

Newly created pools across all chains.

### `GET /api/dex/new-pools/:network`

New pools on a specific network.

| Parameter | Type | Description |
|---|---|---|
| `network` | path | Chain slug |

### `GET /api/dex/top-pools/:network`

Top pools by volume on a network.

| Parameter | Type | Description |
|---|---|---|
| `network` | path | Chain slug |

### `GET /api/dex/pool/:network/:address`

Pool OHLCV candle data.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `network` | path | - | Chain slug |
| `address` | path | - | Pool contract address (hex) |
| `timeframe` | string | `hour` | Candle timeframe |
| `limit` | number | `100` | Max candles (max 1000) |

### `GET /api/dex/token/:network/:address`

Token info with top 20 pools.

| Parameter | Type | Description |
|---|---|---|
| `network` | path | Chain slug |
| `address` | path | Token contract address (hex) |

### `GET /api/dex/pool-search`

Search pools by query.

| Parameter | Type | Description |
|---|---|---|
| `q` | query | Search query (token name, symbol, or address) |

---

## Solana

Endpoints for Solana ecosystem data including DeFi, staking, NFTs, and on-chain analytics.

### `GET /api/solana/overview`

Solana ecosystem overview: SOL price, TPS, slot height, staking stats, DeFi TVL.

### `GET /api/solana/tps`

Solana TPS and network performance metrics.

### `GET /api/solana/validators`

Active validators sorted by stake.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `30` | Max results (max 200) |

### `GET /api/solana/token/:mint`

Token metadata by mint address (via Helius).

| Parameter | Type | Description |
|---|---|---|
| `mint` | path | SPL token mint address |

### `GET /api/solana/nft/collections`

Top Solana NFT collections from CoinGecko.

### `GET /api/solana/supply`

SOL supply distribution: circulating, staked, locked, burned.

### `GET /api/solana/staking`

Staking overview: total staked SOL, active validators, APY, stake distribution.

---

## Whales

Endpoints for whale transaction tracking via Whale Alert.

### `GET /api/whales/transactions`

Large cryptocurrency transactions.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `20` | Max results (max 100) |
| `min_value` | number | `500000` | Minimum USD value |
| `cursor` | string | - | Pagination cursor |

### `GET /api/whales/exchange-flows`

Exchange inflow/outflow analysis estimated from Whale Alert data.

---

## Staking

Endpoints for staking yields and validator data.

### `GET /api/staking/validators/:chain`

Validator list for a chain (currently supports `solana`).

| Parameter | Type | Description |
|---|---|---|
| `chain` | path | Chain name (e.g., `solana`) |

### `GET /api/staking/overview`

Staking overview: top assets, total staked value.

## Governance

Endpoints for on-chain governance data from Snapshot.

### `GET /api/governance/spaces`

Top Snapshot governance spaces by followers.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `20` | Max results (max 100) |

### `GET /api/governance/space/:id`

Space detail: name, members, proposal count, strategies, admins.

| Parameter | Type | Description |
|---|---|---|
| `id` | path | Snapshot space ID |

### `GET /api/governance/proposals/:space`

Proposals for a governance space.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `space` | path | - | Space ID |
| `limit` | number | `10` | Max results (max 50) |
| `state` | string | - | Filter: `active`, `closed`, or `pending` |

### `GET /api/governance/votes/:proposal`

Votes on a specific proposal.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `proposal` | path | - | Proposal ID |
| `limit` | number | `20` | Max results (max 100) |

### `GET /api/governance/active`

All currently active proposals across popular governance spaces.

## NFT

Endpoints for NFT collection data from CoinGecko.

### `GET /api/nft/trending`

Trending NFTs across marketplaces.

### `GET /api/nft/collection/:id`

Collection detail: floor price, volume, owners, supply.

| Parameter | Type | Description |
|---|---|---|
| `id` | path | CoinGecko NFT collection ID |

## Macro

Endpoints for macroeconomic data from Yahoo Finance and other sources.

### `GET /api/macro/dxy`

US Dollar Index (DXY) price and change.

### `GET /api/macro/vix`

CBOE Volatility Index (VIX).

### `GET /api/macro/overview`

Full macro overview combining DXY, rates, gold, VIX, with correlation commentary.

## ETF

Endpoints for crypto ETF data, flows, and market impact.

### `GET /api/etf/overview`

Combined BTC + ETH ETF dashboard.

## Gas

Endpoints for multi-chain gas prices.

### `GET /api/gas/ethereum`

Ethereum gas prices (fast, standard, safe) from Etherscan.

### `GET /api/gas/bsc`

BSC gas oracle.

### `GET /api/gas/polygon`

Polygon gas oracle.

### `GET /api/gas/arbitrum`

Arbitrum gas oracle.

### `GET /api/gas/optimism`

Optimism gas oracle.

### `GET /api/gas/base`

Base gas oracle.

### `GET /api/gas/overview`

Multi-chain gas overview - all networks in a single response.

---

## Security

Endpoints for token, wallet, and dApp security analysis via GoPlus.

### `GET /api/security/token/:chain/:address`

Token security audit: honeypot check, ownership analysis, buy/sell tax, holder distribution.

| Parameter | Type | Description |
|---|---|---|
| `chain` | path | Chain name (e.g., `ethereum`, `bsc`, `arbitrum`) |
| `address` | path | Token contract address |

### `GET /api/security/approval/:chain/:address`

Token approval security check for risky approvals.

| Parameter | Type | Description |
|---|---|---|
| `chain` | path | Chain name |
| `address` | path | Wallet address |

### `GET /api/security/nft/:chain/:address`

NFT security check.

| Parameter | Type | Description |
|---|---|---|
| `chain` | path | Chain name |
| `address` | path | NFT contract address |

## Layer 2

Endpoints for Layer 2 scaling data from L2Beat.

### `GET /api/l2/summary`

All L2 projects with TVL, sorted by TVL descending.

### `GET /api/l2/tvl`

TVL breakdown (canonical, external, native) with 30-day history.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `20` | Max results (max 100) |

### `GET /api/l2/activity`

Transaction activity and TPS across L2s with 7-day history.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `20` | Max results (max 100) |

---

## Portfolio

Endpoints for portfolio analysis, optimization, backtesting, and risk assessment.

### `POST /api/portfolio/value`

Portfolio valuation for given holdings.

**Request body:**
```json
{
  "holdings": [
    { "coinId": "bitcoin", "amount": 0.5 },
    { "coinId": "ethereum", "amount": 10 }
  ],
  "vs_currency": "usd"
}
```

### `POST /api/portfolio/calculate`

Full PnL calculation: value, cost basis, profit/loss, allocations, diversification score.

**Request body:**
```json
{
  "holdings": [
    { "coinId": "bitcoin", "amount": 0.5, "costBasis": 25000 },
    { "coinId": "ethereum", "amount": 10, "costBasis": 1800 }
  ]
}
```

| Field | Type | Description |
|---|---|---|
| `holdings[].coinId` | string | CoinGecko coin ID |
| `holdings[].amount` | number | Quantity held (>0) |
| `holdings[].costBasis` | number | Optional average cost per unit |

### `POST /api/portfolio/analyze`

Deep portfolio analysis: volatility, max drawdown, correlation pairs, concentration risk, recommendations.

### `POST /api/portfolio/optimize`

Portfolio optimization suggestions using risk-parity blending.

**Request body:**
```json
{
  "holdings": [
    { "coinId": "bitcoin", "allocation": 60 },
    { "coinId": "ethereum", "allocation": 30 },
    { "coinId": "solana", "allocation": 10 }
  ],
  "riskTolerance": "moderate",
  "targetReturn": 15
}
```

| Field | Type | Default | Description |
|---|---|---|---|
| `riskTolerance` | string | `moderate` | `conservative`, `moderate`, or `aggressive` |
| `targetReturn` | number | - | Optional target annual return % |

### `POST /api/portfolio/risk`

Risk assessment: VaR (95%), Sharpe ratio, Sortino ratio, max drawdown, concentration risk, per-asset risk contribution.

### `POST /api/portfolio/correlation`

Asset correlation matrix (N×N Pearson correlation with strongest pairs highlighted).

**Request body:**
```json
{
  "coinIds": ["bitcoin", "ethereum", "solana", "avalanche-2"],
  "days": 90
}
```

| Field | Type | Default | Description |
|---|---|---|---|
| `coinIds` | string[] | - | 2-20 CoinGecko coin IDs |
| `days` | number | `90` | Lookback period (7-365) |

### `POST /api/portfolio/backtest`

Historical portfolio backtest with optional rebalancing.

**Request body:**
```json
{
  "holdings": [
    { "coinId": "bitcoin", "allocation": 50 },
    { "coinId": "ethereum", "allocation": 50 }
  ],
  "days": 180,
  "rebalanceFrequency": "monthly",
  "initialInvestment": 10000
}
```

| Field | Type | Default | Description |
|---|---|---|---|
| `days` | number | `90` | Backtest period (7-365) |
| `rebalanceFrequency` | string | `none` | `daily`, `weekly`, `monthly`, or `none` |
| `initialInvestment` | number | `10000` | Starting investment in USD |

**Response includes:** total return, Sharpe ratio, max drawdown, BTC benchmark comparison, timeline data.

### `POST /api/portfolio/diversification`

Diversification score for a portfolio.

### `GET /api/portfolio/volatility/:id`

Volatility and risk metrics for a single coin.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `id` | path | - | CoinGecko coin ID |
| `days` | number | `90` | Lookback period (max 365) |
| `vs` | string | `usd` | Quote currency |

### `GET /api/portfolio/wallet/:address`

Auto-detect portfolio from an Ethereum wallet address.

| Parameter | Type | Description |
|---|---|---|
| `address` | path | Ethereum address (0x + 40 hex chars) |

---

## Agents

Endpoints for AI agent management, execution, and orchestration.

### `GET /api/agents`

List all available agents with metadata, tags, categories, and AI config status.

### `GET /api/agents/categories`

Agent categories with counts.

### `GET /api/agents/search`

Search agents by ID, title, description, or tags.

| Parameter | Type | Description |
|---|---|---|
| `q` | query | Search term (required) |

### `GET /api/agents/discover`

AI-powered agent discovery using semantic/keyword matching.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `q` | query | - | Natural language query (required) |
| `limit` | number | `5` | Max results (max 10) |

### `GET /api/agents/:id`

Agent detail: title, description, system role preview, opening questions.

| Parameter | Type | Description |
|---|---|---|
| `id` | path | Agent identifier |

### `POST /api/agents/:id/run`

Execute an agent task with AI completion and optional live data enrichment.

**Request body:**
```json
{
  "message": "What are the best yield farms on Solana right now?",
  "context": "I have $10k to deploy",
  "enrich": true,
  "maxTokens": 2048
}
```

| Field | Type | Description |
|---|---|---|
| `message` | string | User message (required) |
| `context` | string | Optional additional context |
| `enrich` | boolean | Enable live market data enrichment |
| `maxTokens` | number | Max response tokens |

### `POST /api/agents/multi`

Ask multiple agents simultaneously (max 5).

**Request body:**
```json
{
  "agents": ["defi-yield-farmer", "defi-risk-scoring-engine"],
  "message": "Analyze Aave v3 on Ethereum",
  "maxTokens": 2048
}
```

### `GET /api/agents/orchestrate/templates`

List available workflow templates for multi-agent orchestration.

### `POST /api/agents/orchestrate`

Multi-agent orchestration: plan → execute → synthesize.

**Request body:**
```json
{
  "question": "Analyze ETH risk and suggest a DeFi strategy",
  "template": "defi-analysis",
  "context": "Risk-averse investor"
}
```

---

## Calendar

Endpoints for crypto events from CoinMarketCal and CoinPaprika.

### `GET /api/calendar/events`

Upcoming hot crypto events.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `page` | number | `1` | Page number |
| `max` | number | `50` | Results per page (max 100) |
| `sortBy` | string | `hot_events` | Sort order |

### `GET /api/calendar/coin/:symbol`

Events for a specific coin.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | path | - | Coin symbol |
| `page` | number | `1` | Page number |
| `max` | number | `25` | Results per page (max 100) |

### `GET /api/calendar/categories`

Event categories.

### `GET /api/calendar/category/:id`

Events by category.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `id` | path | - | Category ID (number) |
| `page` | number | `1` | Page number |
| `max` | number | `25` | Results per page (max 100) |

### `GET /api/calendar/coins`

Coins with upcoming events.

### `GET /api/calendar/paprika/:coinId`

CoinPaprika events for a coin.

| Parameter | Type | Description |
|---|---|---|
| `coinId` | path | CoinPaprika coin ID |

### `GET /api/calendar/aggregate`

Aggregated events from all sources.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `days` | number | `30` | Lookback period |

---

## Oracles

Endpoints for oracle price feed data from Chainlink, Pyth, and DIA.

### `GET /api/oracles/chainlink/feeds`

Chainlink Ethereum mainnet price feeds.

### `GET /api/oracles/chainlink/all`

All Chainlink feed directories across all networks.

### `GET /api/oracles/dia/quote/:symbol`

DIA oracle price quote.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Token symbol |

### `GET /api/oracles/dia/assets`

DIA asset list.

### `GET /api/oracles/dia/supply/:symbol`

DIA circulating supply data.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Token symbol |

### `GET /api/oracles/pyth/feeds`

Pyth Network feed IDs.

### `POST /api/oracles/pyth/prices`

Pyth latest prices for given feed IDs.

**Request body:**
```json
{
  "ids": ["0xe62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43"]
}
```

---

## Unlocks

Endpoints for token unlock schedules and emission tracking.

### `GET /api/unlocks/upcoming`

Upcoming token unlocks.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `days` | number | `30` | Lookahead period (1-365) |

### `GET /api/unlocks/token/:symbol`

Unlock schedule for a specific token.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Token symbol |

### `GET /api/unlocks/calendar`

Calendar view of token unlocks.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `days` | number | `90` | Lookahead period (1-365) |

### `GET /api/unlocks/large`

Large unlocks above a USD threshold.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `threshold` | number | `10000000` | Minimum USD value (min $100K) |
| `days` | number | `90` | Lookahead period (1-365) |

### `GET /api/unlocks/impact/:symbol`

Unlock price impact analysis for a token.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Token symbol |

### `GET /api/unlocks/cliff`

Upcoming cliff unlocks.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `days` | number | `90` | Lookahead period (1-365) |

### `GET /api/unlocks/vesting/:symbol`

Full vesting schedule for a token.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Token symbol |

### `GET /api/unlocks/protocols`

All protocols with emission data.

### `GET /api/unlocks/protocol/:name`

Emission schedule for a specific protocol.

| Parameter | Type | Description |
|---|---|---|
| `name` | path | Protocol name |

### `GET /api/unlocks/supply/:name`

Protocol supply breakdown.

| Parameter | Type | Description |
|---|---|---|
| `name` | path | Protocol name |

### `GET /api/unlocks/tracked`

List of all tracked major protocol emissions.

---

## Social

Endpoints for social media metrics, sentiment, and developer activity.

### `GET /api/social/stats/:symbol`

Aggregated social stats for a coin.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Token symbol (auto-uppercased) |

### `GET /api/social/trending`

Trending coins on social media.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `20` | Max results (max 50) |

### `GET /api/social/volume/:symbol`

Social volume (mention count) over time.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | path | - | Token symbol |
| `days` | number | `30` | Lookback period (max 90) |

### `GET /api/social/sentiment/:symbol`

Social sentiment analysis.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Token symbol |

### `GET /api/social/influencers/:symbol`

Top social influencers for a coin.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | path | - | Token symbol |
| `limit` | number | `20` | Max results (max 50) |

### `GET /api/social/reddit/:symbol`

Reddit activity metrics.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Token symbol |

### `GET /api/social/github/:symbol`

GitHub development activity.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Token symbol |

### `GET /api/social/correlation`

Social vs price correlation analysis.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | query | - | Token symbol (required) |
| `days` | number | `30` | Lookback period (max 90) |

### `GET /api/social/profile/:id`

Social profile for a coin.

| Parameter | Type | Description |
|---|---|---|
| `id` | path | CoinGecko coin ID |

### `GET /api/social/profiles`

Batch social profiles.

| Parameter | Type | Description |
|---|---|---|
| `ids` | query | Comma-separated CoinGecko coin IDs (max 20, required) |

### `GET /api/social/fear-greed`

Fear & Greed Index.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `days` | number | `1` | Number of data points (max 365) |

### `GET /api/social/fear-greed/history`

Fear & Greed history.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `30` | Number of data points (max 365) |

### `GET /api/social/lunar/top`

Top coins by social volume (LunarCrush).

| Parameter | Type | Default | Description |
|---|---|---|---|
| `sort` | string | `galaxy_score` | Sort metric |
| `limit` | number | `50` | Max results (max 100) |

### `GET /api/social/lunar/feed/:symbol`

LunarCrush social feed for a coin.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | path | - | Token symbol |
| `limit` | number | `20` | Max results (max 50) |

### `GET /api/social/lunar/:symbol`

LunarCrush metrics for a coin.

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Token symbol |

### `GET /api/social/cc/history/:coinId`

CryptoCompare social history.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `coinId` | path | - | CryptoCompare coin ID (number) |
| `limit` | number | `30` | Data points (max 365) |

### `GET /api/social/cc/:coinId`

CryptoCompare social stats.

| Parameter | Type | Description |
|---|---|---|
| `coinId` | path | CryptoCompare coin ID (number) |

### `GET /api/social/dashboard`

Aggregate social dashboard combining all social data sources.

---

## DePIN

Endpoints for Decentralized Physical Infrastructure Network data.

### `GET /api/depin/projects`

All DePIN projects.

### `GET /api/depin/project/:slug`

Single project detail.

| Parameter | Type | Description |
|---|---|---|
| `slug` | path | Project slug |

### `GET /api/depin/categories`

Project categories.

### `GET /api/depin/metrics`

Aggregate DePIN metrics.

### `GET /api/depin/category/:category`

Projects by category.

| Parameter | Type | Description |
|---|---|---|
| `category` | path | Category name |

---

## Exchanges

Endpoints for exchange data from CoinCap, Bybit, OKX, and Deribit.

### `GET /api/exchanges/list`

Ranked list of exchanges from CoinCap.

### `GET /api/exchanges/rates`

All conversion rates from CoinCap.

### `GET /api/exchanges/rates/:id`

Single conversion rate.

| Parameter | Type | Description |
|---|---|---|
| `id` | path | Rate ID |

### `GET /api/exchanges/bybit/insurance`

Bybit insurance fund history.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `coin` | string | `BTC` | Coin filter |

### `GET /api/exchanges/bybit/risk-limit`

Bybit risk limits for a symbol.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | string | `BTCUSDT` | Trading pair |
| `category` | string | `linear` | Market category |

### `GET /api/exchanges/deribit/index`

Deribit index prices.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `currency` | string | `BTC` | Currency |

### `GET /api/exchanges/coincap/candles`

CoinCap exchange candles.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `exchange` | string | `binance` | Exchange ID |
| `base` | string | `bitcoin` | Base asset |
| `quote` | string | `tether` | Quote asset |
| `interval` | string | `h1` | Candle interval |

### `GET /api/exchanges/okx/spot`

OKX spot tickers (top 200).

### `GET /api/exchanges/okx/ticker/:instId`

OKX single ticker.

| Parameter | Type | Description |
|---|---|---|
| `instId` | path | Instrument ID (e.g., `BTC-USDT`) |

### `GET /api/exchanges/okx/instruments`

OKX instruments listing.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `type` | string | `SPOT` | Instrument type |

### `GET /api/exchanges/okx/funding/:instId`

OKX funding rate.

| Parameter | Type | Description |
|---|---|---|
| `instId` | path | Instrument ID |

### `GET /api/exchanges/okx/mark-price`

OKX mark prices.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `type` | string | `SWAP` | Instrument type |
| `instId` | string | - | Optional instrument filter |

### `GET /api/exchanges/bybit/spot`

Bybit spot tickers (top 200).

### `GET /api/exchanges/deribit/funding/:instrument`

Deribit funding rate.

| Parameter | Type | Description |
|---|---|---|
| `instrument` | path | Deribit instrument name |

### `GET /api/exchanges/:id/markets`

Markets on an exchange from CoinCap.

| Parameter | Type | Description |
|---|---|---|
| `id` | path | Exchange ID |

### `GET /api/exchanges/:id`

Single exchange detail from CoinCap.

| Parameter | Type | Description |
|---|---|---|
| `id` | path | Exchange ID |

---

## Aggregate

Endpoints for multi-source data aggregation (CoinGecko, CoinPaprika, CoinCap).

### `GET /api/aggregate/prices/:ids`

Price from 3 sources with average calculation.

| Parameter | Type | Description |
|---|---|---|
| `ids` | path | Comma-separated uppercase symbols (e.g., `BTC,ETH,SOL`) |

### `GET /api/aggregate/global`

Global stats cross-checked from CoinGecko + CoinPaprika + Fear & Greed.

### `GET /api/aggregate/tickers`

CoinPaprika tickers: price, volume, market cap, change.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `100` | Max results (max 250) |

### `GET /api/aggregate/assets`

CoinCap assets: rank, price, market cap, supply.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `100` | Max results (max 250) |

### `GET /api/aggregate/history/:id`

CoinCap price history.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `id` | path | - | CoinCap asset ID |
| `interval` | string | `h1` | Data interval |

### `GET /api/aggregate/top-movers`

Biggest 24h gainers and losers from the top 250 by market cap.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `10` | Max results (max 25) |

### `GET /api/aggregate/market-overview`

Full market dashboard: global stats, fear/greed, trending, top coins, top chains TVL, DeFi TVL.

---

## Research

Endpoints for deep asset research using Messari and CryptoCompare.

### `GET /api/research/assets`

Asset rankings with ROI metrics from Messari.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `50` | Max results (max 200) |
| `page` | number | `1` | Page number |

### `GET /api/research/asset/:slug`

Deep asset profile: market data, supply, ATH, ROI, risk, on-chain metrics, developer activity.

| Parameter | Type | Description |
|---|---|---|
| `slug` | path | Messari asset slug |

### `GET /api/research/asset/:slug/markets`

Exchange/pair data for an asset (top 50 markets).

| Parameter | Type | Description |
|---|---|---|
| `slug` | path | Messari asset slug |

### `GET /api/research/asset/:slug/market`

Real-time market data from Messari.

| Parameter | Type | Description |
|---|---|---|
| `slug` | path | Messari asset slug |

### `GET /api/research/signals/:symbol`

Trading signals from IntoTheBlock (via CryptoCompare).

| Parameter | Type | Description |
|---|---|---|
| `symbol` | path | Token symbol (auto-uppercased) |

### `GET /api/research/social/:coinId`

Social metrics: Twitter, Reddit, GitHub activity from CryptoCompare.

| Parameter | Type | Description |
|---|---|---|
| `coinId` | path | CryptoCompare coin ID (number) |

### `GET /api/research/compare`

Compare multiple assets side by side.

| Parameter | Type | Description |
|---|---|---|
| `slugs` | query | Comma-separated Messari slugs (max 10, required) |

### `GET /api/research/top-volume`

Top coins by 24h volume from CryptoCompare.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `50` | Max results (max 100) |

### `GET /api/research/news`

CryptoCompare news feed (top 50 articles).

| Parameter | Type | Description |
|---|---|---|
| `categories` | query | Category filter (optional) |

### `GET /api/research/news/categories`

CryptoCompare news categories.

### `GET /api/research/exchanges/:symbol`

Top exchanges for a symbol.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | path | - | Token symbol (auto-uppercased) |
| `limit` | number | `20` | Max results (max 50) |

### `GET /api/research/price`

Multi-symbol price lookup from CryptoCompare.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `fsyms` | string | `BTC,ETH` | From symbols (comma-separated) |
| `tsyms` | string | `USD` | To symbols (comma-separated) |

### `GET /api/research/price-full`

Detailed multi-symbol price data: volume, market cap, 24h change, high/low.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `fsyms` | string | `BTC,ETH` | From symbols |
| `tsyms` | string | `USD` | To symbols |

### `GET /api/research/histoday/:symbol`

Daily OHLCV candles from CryptoCompare.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | path | - | Token symbol (auto-uppercased) |
| `vs` | string | `USD` | Quote currency |
| `limit` | number | `30` | Number of candles (max 365) |

### `GET /api/research/histohour/:symbol`

Hourly OHLCV candles from CryptoCompare.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `symbol` | path | - | Token symbol (auto-uppercased) |
| `vs` | string | `USD` | Quote currency |
| `limit` | number | `24` | Number of candles (max 168) |

### `GET /api/research/top-mcap`

Top coins by market cap from CryptoCompare.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `vs` | string | `USD` | Quote currency |
| `limit` | number | `50` | Max results (max 100) |

### `GET /api/research/blockchains`

Available blockchain data from CryptoCompare.

### `GET /api/research/search`

Search assets via Messari.

| Parameter | Type | Description |
|---|---|---|
| `q` | query | Search term (required) |

---

## Anomaly Detection

Endpoints for the real-time anomaly detection engine (Modified Z-Score / MAD-based).

### `GET /api/anomalies`

Recent anomaly events with filtering.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `severity` | string | - | Filter: `info`, `warning`, `critical` |
| `type` | string | - | Anomaly type filter |
| `asset` | string | - | Asset name filter (case-insensitive contains) |
| `limit` | number | `50` | Max results (max 200) |

### `GET /api/anomalies/stats`

Detection engine statistics: severity counts, top assets, top anomaly types.

### `GET /api/anomalies/types`

Available anomaly types with configuration (z-score threshold, min data points, cooldown).

### `GET /api/anomalies/config`

Current detector configuration (MAD-based z-score method).

### `GET /api/anomalies/stream`

**Server-Sent Events** - real-time anomaly stream. Events sent by severity with a 30-second keep-alive ping.

```
GET /api/anomalies/stream
Accept: text/event-stream

event: anomaly
data: {"type":"price_spike","asset":"BTC","severity":"warning","zScore":3.2,...}

event: ping
data: {"timestamp":"..."}
```

---

## Export (Admin)

Endpoints for BigQuery data export. All require admin API key via `X-API-Key` header.

### `POST /api/admin/export`

Trigger a full BigQuery export (non-blocking, returns immediately with export ID).

### `GET /api/admin/export/status`

Get status of current and recent exports with manifests from GCS.

### `GET /api/admin/export/tables`

List all exportable BigQuery tables.

### `GET /api/admin/export/manifest/:id`

Fetch a specific export manifest.

| Parameter | Type | Description |
|---|---|---|
| `id` | path | Export ID (must start with `export-`) |

---

---

## WebSocket Endpoints

Upgrade endpoints (see [WEBSOCKET.md](WEBSOCKET.md) for message formats):

| Path | Description |
|---|---|
| `ws://host/ws` | Unified endpoint with channel subscriptions: prices, trades, news, alerts, gas |
| `ws://host/ws/prices` | Real-time price updates (5 Hz throttle, CoinCap upstream) |
| `ws://host/ws/bitcoin` | Bitcoin blocks, fee changes and mempool updates (Mempool.space) |
| `ws://host/ws/trades` | Live DEX trades (DexScreener) |
| `ws://host/ws/alerts` | Anomaly detection alerts |

`GET /ws/status` is a plain HTTP endpoint that returns connection counts and channel subscription stats.

---

## Error Codes

The `code` field of an error body, with its HTTP status (`src/lib/api-error.ts`):

| HTTP | Codes |
|---:|---|
| 400 | `INVALID_REQUEST`, `INVALID_JSON`, `MISSING_PARAMETER`, `INVALID_PARAMETER`, `VALIDATION_FAILED`, `DUPLICATE_ENTRY` |
| 401 | `UNAUTHORIZED`, `INVALID_API_KEY`, `EXPIRED_API_KEY` |
| 402 | `PAYMENT_REQUIRED`, `INVALID_PAYMENT`, `INSUFFICIENT_CREDITS` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 405 | `METHOD_NOT_ALLOWED` |
| 413 | `REQUEST_TOO_LARGE` |
| 429 | `RATE_LIMIT_EXCEEDED` |
| 500 | `INTERNAL_ERROR`, `DATABASE_ERROR`, `AI_SERVICE_ERROR`, `CACHE_ERROR`, `STORAGE_ERROR` |
| 501 | `NOT_IMPLEMENTED` |
| 502 | `UPSTREAM_ERROR` |
| 503 | `SERVICE_UNAVAILABLE` |
| 504 | `TIMEOUT` |

---

## Route index

Every route registered in the code, generated from `src/index.ts` and `src/routes/*.ts` (471 routes in 40 modules, plus the meta endpoints above). Query parameters are the ones the handler reads with `c.req.query(...)`; path parameters are in the path. Descriptions come from the route file headers; a dash means the handler has none.

### Market data (mounted at /api)

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/coins` | - | Top coins by market cap |
| GET | `/api/coin/:id` | - | Coin detail |
| GET | `/api/price` | - | Simple price lookup |
| GET | `/api/trending` | - | Trending coins |
| GET | `/api/global` | - | Global market stats |
| GET | `/api/search` | - | Search coins |
| GET | `/api/chart/:id` | - | Price chart data |
| GET | `/api/ohlc/:id` | - | OHLC candles |
| GET | `/api/categories` | - | Market categories |
| GET | `/api/fear-greed` | - | Fear & Greed Index |
| GET | `/api/dex/search` | `q` | DEX pair search |
| GET | `/api/gainers` | - | Top 24h gainers |
| GET | `/api/losers` | - | Top 24h losers |
| GET | `/api/high-volume` | - | Highest volume coins |
| GET | `/api/ath-distance` | - | Coins ranked by distance from ATH |
| GET | `/api/compare` | - | Compare multiple coins side-by-side |
| GET | `/api/dominance` | - | Dominance chart (BTC, ETH, etc.) |
| GET | `/api/paprika/global` | - | CoinPaprika global market data |
| GET | `/api/paprika/tickers` | - | CoinPaprika tickers |
| GET | `/api/coincap/assets` | - | CoinCap asset rankings |
| GET | `/api/coincap/history/:id` | - | CoinCap price history |
| GET | `/api/market-overview` | - | Combined multi-source market overview |
| GET | `/api/coinlore/global` | - | - |
| GET | `/api/coinlore/tickers` | - | - |
| GET | `/api/coinlore/coin/:id` | - | - |
| GET | `/api/coinlore/exchanges` | - | - |
| GET | `/api/coinlore/coin/:id/markets` | - | - |
| GET | `/api/coinlore/coin/:id/social` | - | - |
| GET | `/api/rates` | - | - |
| GET | `/api/exchanges/coincap` | - | - |
| GET | `/api/markets` | - | - |
| GET | `/api/paprika/coin/:id` | - | - |
| GET | `/api/paprika/coin/:id/ohlcv` | - | - |
| GET | `/api/paprika/exchanges` | - | - |
| GET | `/api/paprika/coin/:id/events` | - | - |
| GET | `/api/dex/pairs/:chain` | - | - |
| GET | `/api/dex/pair/:chain/:address` | - | - |
| GET | `/api/btc-exchange-rates` | - | - |

### defi

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/defi/protocols` | `category`, `chain`, `limit` | Top DeFi protocols by TVL |
| GET | `/api/defi/protocol/:slug` | - | Protocol detail + TVL history |
| GET | `/api/defi/chains` | - | Chain TVL rankings |
| GET | `/api/defi/chain/:name` | - | Chain TVL history |
| GET | `/api/defi/yields` | `chain`, `limit`, `min_apy`, `min_tvl`, `project`, `stablecoin` | Top yield opportunities |
| GET | `/api/defi/stablecoins` | - | Stablecoin market data |
| GET | `/api/defi/dex-volumes` | - | DEX volume rankings |
| GET | `/api/defi/fees` | - | Protocol fees & revenue |
| GET | `/api/defi/bridges` | - | Cross-chain bridges |
| GET | `/api/defi/raises` | `limit` | Recent funding rounds |
| GET | `/api/defi/hacks` | `limit` | - |
| GET | `/api/defi/treasuries` | `limit` | - |
| GET | `/api/defi/tvl/history` | - | - |
| GET | `/api/defi/revenue` | `limit` | - |
| GET | `/api/defi/nft-marketplaces` | - | - |
| GET | `/api/defi/options-volume` | - | - |
| GET | `/api/defi/derivatives-volume` | - | - |
| GET | `/api/defi/defi-liquidations` | - | - |

### news

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/news` | `category`, `limit`, `page`, `source` | Latest news |
| GET | `/api/news/search` | `limit`, `q` | Search news |
| GET | `/api/news/bitcoin` | `limit` | Bitcoin news |
| GET | `/api/news/defi` | `limit` | DeFi news |
| GET | `/api/news/breaking` | `limit` | Breaking news (last 2h) |
| GET | `/api/news/trending` | `limit` | Trending topics |
| GET | `/api/news/sources` | - | Available sources |
| GET | `/api/news/ethereum` | `limit` | Ethereum news |
| GET | `/api/news/nft` | `limit` | NFT news |
| GET | `/api/news/regulation` | `limit` | Regulation news |
| GET | `/api/news/altcoins` | `limit` | Altcoin news |
| GET | `/api/news/layer2` | `limit` | Layer 2 news |
| GET | `/api/news/mining` | `limit` | Mining news |
| GET | `/api/news/stablecoins` | `limit` | Stablecoin news |
| GET | `/api/news/exchange` | `limit` | Exchange news |
| GET | `/api/news/categories` | - | - |
| GET | `/api/news/homepage` | `breaking`, `latest`, `trending` | - |
| GET | `/api/news/category/:cat` | `limit` | Dynamic category news |

### onchain

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/onchain/gas` | - | Multi-chain gas prices |
| GET | `/api/onchain/bitcoin/fees` | - | Bitcoin fee estimates |
| GET | `/api/onchain/bitcoin/stats` | - | Bitcoin network stats |
| GET | `/api/onchain/token/:address` | - | Token info by address (DexScreener) |
| GET | `/api/onchain/prices` | `coins` | Multi-chain token prices (DeFiLlama) |
| GET | `/api/onchain/bitcoin/overview` | - | Combined Bitcoin overview |
| GET | `/api/onchain/tvl` | `limit` | Cross-chain TVL summary |
| GET | `/api/onchain/tvl/:chain` | - | Single chain TVL history |
| GET | `/api/onchain/stablecoins` | - | Stablecoin on-chain data |
| GET | `/api/onchain/bridges` | - | Bridge volume data |
| GET | `/api/onchain/dex-volume` | - | On-chain DEX volumes |
| GET | `/api/onchain/bitcoin/mempool` | - | - |
| GET | `/api/onchain/bitcoin/blocks` | `limit` | - |
| GET | `/api/onchain/bitcoin/difficulty` | - | - |
| GET | `/api/onchain/bitcoin/lightning` | - | - |
| GET | `/api/onchain/bitcoin/miners` | `period` | - |
| GET | `/api/onchain/bitcoin/address/:addr` | - | - |
| GET | `/api/onchain/bitcoin/network` | - | - |
| GET | `/api/onchain/bitcoin/difficulty-raw` | - | - |
| GET | `/api/onchain/bitcoin/block-count` | - | - |
| GET | `/api/onchain/bitcoin/latest-block` | - | - |
| GET | `/api/onchain/bitcoin/price-chart` | - | - |
| GET | `/api/onchain/bitcoin/hashrate-history` | `period` | - |
| GET | `/api/onchain/eth/supply` | - | - |
| GET | `/api/onchain/eth/price` | - | - |
| GET | `/api/onchain/erc20/holders/:address` | - | - |

### ai

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/ai/sentiment/:coin` | - | AI sentiment analysis for a coin |
| GET | `/api/ai/digest` | - | Daily market digest |
| GET | `/api/ai/signals` | - | AI trading signal scan |
| POST | `/api/ai/ask` | - | Ask anything about crypto |
| GET | `/api/ai/providers` | - | List configured AI providers |
| GET | `/api/ai/compare` | `ids` | AI side-by-side coin comparison |
| GET | `/api/ai/explain/:topic` | `level` | AI crypto concept explainer |
| GET | `/api/ai/risk/:protocol` | - | AI DeFi risk assessment |
| GET | `/api/ai/yield-analysis` | - | AI yield opportunity analysis |
| GET | `/api/ai/portfolio-review` | `holdings` | AI portfolio allocation review |
| GET | `/api/ai/whale-alert` | - | AI whale activity analysis |
| GET | `/api/ai/narrative` | - | AI narrative/trend analysis |
| GET | `/api/ai/fear-greed-explain` | - | AI Fear & Greed interpretation |
| GET | `/api/ai/chain-compare` | `chains` | AI chain comparison |
| GET | `/api/ai/stablecoin-risk` | - | AI stablecoin risk analysis |
| GET | `/api/ai/defi-overview` | - | AI DeFi market overview |
| GET | `/api/ai/market-regime` | - | AI market regime detection |
| GET | `/api/ai/correlation` | `ids` | AI correlation analysis |
| GET | `/api/ai/news-analysis` | - | AI news impact analysis |

### cex

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/cex/tickers` | `limit`, `quote` | All 24h tickers (or filter by quote asset) |
| GET | `/api/cex/ticker/:symbol` | - | 24h ticker for a symbol (e.g. BTCUSDT) |
| GET | `/api/cex/price/:symbol` | - | Current price for a symbol |
| GET | `/api/cex/prices` | `limit`, `quote` | All current prices |
| GET | `/api/cex/orderbook/:symbol` | `limit` | Order book depth |
| GET | `/api/cex/trades/:symbol` | `limit` | Recent trades |
| GET | `/api/cex/klines/:symbol` | `interval`, `limit` | Candlestick/kline data |
| GET | `/api/cex/pairs` | `quote`, `status` | Available trading pairs |
| GET | `/api/cex/book-ticker` | `quote`, `symbol` | Best bid/ask for all pairs |
| GET | `/api/cex/mini-ticker` | `quote` | - |
| GET | `/api/cex/avg-price/:symbol` | - | - |

### derivatives

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/derivatives/funding` | - | Funding rates across exchanges |
| GET | `/api/derivatives/funding/:symbol` | - | Funding rate for a symbol |
| GET | `/api/derivatives/oi` | - | Open interest overview |
| GET | `/api/derivatives/oi/:symbol` | - | OI breakdown by exchange |
| GET | `/api/derivatives/liquidations` | - | Liquidation data |
| GET | `/api/derivatives/long-short/:symbol` | - | Long/short ratio history |

### bitcoin

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/bitcoin/overview` | - | Bitcoin market + on-chain overview |
| GET | `/api/bitcoin/price` | - | BTC price from multiple sources |
| GET | `/api/bitcoin/metrics` | - | On-chain metrics (active addresses, hash rate, etc.) |
| GET | `/api/bitcoin/mining` | - | Mining statistics (difficulty, hash rate, revenue) |
| GET | `/api/bitcoin/mempool` | - | Mempool stats (tx count, size, fee estimates) |
| GET | `/api/bitcoin/fees` | - | Fee estimates by priority |
| GET | `/api/bitcoin/address/:address` | - | Bitcoin address balance and history |
| GET | `/api/bitcoin/tx/:txid` | - | Transaction detail |
| GET | `/api/bitcoin/block/:height` | - | Block detail by height |
| GET | `/api/bitcoin/blocks/latest` | - | Latest blocks |
| GET | `/api/bitcoin/halving` | - | Next halving countdown |
| GET | `/api/bitcoin/supply` | - | Supply breakdown (mined, lost, held) |
| GET | `/api/bitcoin/utxo-stats` | - | UTXO set statistics |
| GET | `/api/bitcoin/lightning` | - | Lightning Network statistics |
| GET | `/api/bitcoin/dominance` | - | BTC dominance chart |
| GET | `/api/bitcoin/stock-to-flow` | - | Stock-to-flow model data |
| GET | `/api/bitcoin/rainbow` | - | Rainbow chart price bands |
| GET | `/api/bitcoin/hodl-waves` | - | HODL waves (UTXO age distribution) |
| GET | `/api/bitcoin/exchange-balance` | - | BTC on exchanges over time |
| GET | `/api/bitcoin/whale-holdings` | - | Top BTC holder analysis |
| GET | `/api/bitcoin/stats` | - | Network stats (legacy) |
| GET | `/api/bitcoin/difficulty` | - | Difficulty adjustment progress |
| GET | `/api/bitcoin/block-height` | - | Latest block height |

### analytics

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/analytics/market-regime` | - | Current market regime classification |
| GET | `/api/analytics/sector-performance` | `limit` | Sector/category performance |
| GET | `/api/analytics/correlation-matrix` | `days`, `limit` | Top coin correlation matrix |
| GET | `/api/analytics/volatility-ranking` | `days`, `limit`, `order` | Coins ranked by volatility |
| GET | `/api/analytics/momentum-scanner` | `limit` | Momentum signal scanner |
| GET | `/api/analytics/value-metrics` | `limit` | Value metrics (NVT proxies, etc.) |
| GET | `/api/analytics/seasonality/:id` | - | Monthly/daily seasonality patterns |
| GET | `/api/analytics/sharpe-ranking` | `days`, `limit` | Coins ranked by Sharpe ratio |
| GET | `/api/analytics/drawdown-analysis` | `days`, `limit` | Max drawdown analysis |
| GET | `/api/analytics/altcoin-season` | - | Altcoin season index |
| GET | `/api/analytics/market-breadth` | - | Market breadth indicators |
| GET | `/api/analytics/heat-map` | `limit` | Performance heat map by timeframe |
| GET | `/api/analytics/correlation` | `days`, `ids` | Cross-asset correlation matrix |
| GET | `/api/analytics/volatility` | `days`, `limit` | Historical volatility rankings |
| GET | `/api/analytics/l2` | `limit`, `sort` | Layer 2 comparison data |
| GET | `/api/analytics/revenue` | `limit`, `period` | Protocol revenue rankings |
| GET | `/api/analytics/tt/projects` | - | - |
| GET | `/api/analytics/tt/project/:id` | - | - |
| GET | `/api/analytics/tt/fees` | `limit` | - |
| GET | `/api/analytics/tt/active-users` | `limit` | - |
| GET | `/api/analytics/tt/market/:metric` | `days` | - |

### dex

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/dex/networks` | - | Supported DEX networks |
| GET | `/api/dex/trending-pools` | - | Trending DEX pools across all chains |
| GET | `/api/dex/trending-pools/:network` | - | Trending pools on a specific network |
| GET | `/api/dex/new-pools` | - | Newly created pools |
| GET | `/api/dex/new-pools/:network` | - | New pools on a specific network |
| GET | `/api/dex/top-pools/:network` | - | Top pools by volume on a network |
| GET | `/api/dex/pool/:network/:address` | `limit` | Pool OHLCV candle data |
| GET | `/api/dex/token/:network/:address` | - | Token info + pools |
| GET | `/api/dex/pool-search` | - | Search pools |

### security

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/security/token/:chainId/:address` | - | Token security audit |
| GET | `/api/security/address/:chainId/:address` | - | Address risk check |
| GET | `/api/security/nft/:chainId/:address` | - | NFT contract security |
| GET | `/api/security/dapp` | - | dApp phishing check |
| GET | `/api/security/chains` | - | Supported chains |
| GET | `/api/security/approval/:chainId/:address` | - | - |

### l2

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/l2/summary` | - | All L2 projects with TVL |
| GET | `/api/l2/tvl` | `limit` | TVL breakdown (canonical, external, native) |
| GET | `/api/l2/activity` | `limit` | Transaction activity / TPS across L2s |

### gas

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/gas` | - | All-chain gas overview |
| GET | `/api/gas/:chain` | `source` | Gas for a specific chain |
| GET | `/api/gas/eth/supply` | - | - |
| GET | `/api/gas/eth/price` | - | - |
| GET | `/api/gas/eth/token/:address/holders` | - | - |

### research

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/research/assets` | `limit`, `page` | Asset rankings with metrics |
| GET | `/api/research/asset/:slug` | - | Deep asset profile & metrics |
| GET | `/api/research/asset/:slug/markets` | - | Exchange/pair data for asset |
| GET | `/api/research/signals/:symbol` | - | Trading signals (IntoTheBlock) |
| GET | `/api/research/social/:coinId` | - | Social metrics (Twitter, Reddit, GitHub) |
| GET | `/api/research/compare` | `slugs` | Compare multiple assets (?slugs=bitcoin,ethereum) |
| GET | `/api/research/top-volume` | `limit` | Top coins by 24h volume |
| GET | `/api/research/news` | `categories` | CryptoCompare news feed |
| GET | `/api/research/exchanges/:symbol` | `limit` | - |
| GET | `/api/research/price` | `fsyms`, `tsyms` | - |
| GET | `/api/research/price-full` | `fsyms`, `tsyms` | - |
| GET | `/api/research/histoday/:symbol` | `limit`, `vs` | - |
| GET | `/api/research/histohour/:symbol` | `limit`, `vs` | - |
| GET | `/api/research/top-mcap` | `limit`, `vs` | - |
| GET | `/api/research/news/categories` | - | - |
| GET | `/api/research/blockchains` | - | - |
| GET | `/api/research/search` | `q` | - |
| GET | `/api/research/asset/:slug/market` | - | - |

### aggregate

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/aggregate/prices/:ids` | - | Price from 3+ sources |
| GET | `/api/aggregate/global` | - | Global stats cross-checked |
| GET | `/api/aggregate/tickers` | `limit` | CoinPaprika tickers |
| GET | `/api/aggregate/assets` | `limit` | CoinCap assets |
| GET | `/api/aggregate/history/:id` | `interval` | CoinCap price history |
| GET | `/api/aggregate/top-movers` | `limit` | Biggest 24h gainers/losers |
| GET | `/api/aggregate/market-overview` | - | Full market dashboard |

### agents

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/agents` | - | List all available agents |
| GET | `/api/agents/categories` | - | List agent categories |
| GET | `/api/agents/search` | `q` | Search agents |
| GET | `/api/agents/discover` | `limit`, `q` | - |
| GET | `/api/agents/:id` | - | Agent detail & metadata |
| POST | `/api/agents/:id/run` | - | Execute an agent task (AI + live data) |
| POST | `/api/agents/multi` | - | Ask multiple agents at once |
| GET | `/api/agents/orchestrate/templates` | - | - |
| POST | `/api/agents/orchestrate` | - | - |

### perps

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/perps/overview` | - | Multi-exchange perp overview |
| GET | `/api/perps/funding` | - | Cross-exchange funding rates |
| GET | `/api/perps/funding/:symbol` | - | Funding rate for one asset across exchanges |
| GET | `/api/perps/oi` | - | Open interest overview |
| GET | `/api/perps/oi/:symbol` | - | OI for one asset across exchanges |
| GET | `/api/perps/markets` | - | All perp markets (Hyperliquid) |
| GET | `/api/perps/markets/dydx` | - | dYdX markets |
| GET | `/api/perps/markets/bybit` | - | Bybit linear markets |
| GET | `/api/perps/markets/okx` | - | OKX swap markets |
| GET | `/api/perps/orderbook/:exchange/:symbol` | - | Orderbook |
| GET | `/api/perps/trades/:exchange/:symbol` | - | Recent trades |
| GET | `/api/perps/klines/:exchange/:symbol` | `interval`, `limit` | Klines |
| GET | `/api/perps/options/:currency` | - | - |
| GET | `/api/perps/volatility/:currency` | - | - |
| GET | `/api/perps/dydx/sparklines` | `period` | dYdX sparklines |
| GET | `/api/perps/hl/user/:address` | - | - |
| GET | `/api/perps/hl/mids` | - | - |
| GET | `/api/perps/hl/stats` | - | - |
| GET | `/api/perps/deribit/currencies` | - | - |

### governance

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/governance/proposals/:space` | `limit`, `offset`, `state` | Proposals for a DAO space |
| GET | `/api/governance/active` | - | Active proposals across major DAOs |
| GET | `/api/governance/spaces` | `limit`, `offset` | Popular DAO spaces |
| GET | `/api/governance/space/:id` | - | Space detail |
| GET | `/api/governance/votes/:proposalId` | `limit` | Votes on a proposal |
| GET | `/api/governance/search` | `q` | Search spaces |
| GET | `/api/governance/top-spaces` | `limit` | - |

### macro

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/macro/overview` | - | All macro data at once |
| GET | `/api/macro/indices` | - | Stock market indices |
| GET | `/api/macro/commodities` | - | Gold, silver, oil, natgas |
| GET | `/api/macro/bonds` | - | Treasury yields |
| GET | `/api/macro/vix` | - | Volatility index |
| GET | `/api/macro/dxy` | - | US Dollar index |
| GET | `/api/macro/crypto` | - | BTC, ETH, SOL, BNB benchmarks |
| GET | `/api/macro/quote/:symbol` | - | Raw Yahoo Finance quote |

### solana

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/solana/overview` | - | Solana ecosystem overview |
| GET | `/api/solana/tokens` | `limit` | Top Solana tokens by market cap |
| GET | `/api/solana/token/:mint` | - | Token detail by mint address |
| GET | `/api/solana/quote` | `amount`, `dexes`, `inputMint`, `input_mint`, `outputMint`, `output_mint`, `slippage`, `slippageBps` | Jupiter swap quote |
| GET | `/api/solana/routes/:inputMint/:outputMint` | `amount` | Best swap routes |
| GET | `/api/solana/price/:mint` | `vs` | Token price via Jupiter |
| GET | `/api/solana/prices` | `ids`, `vs` | Batch token prices |
| GET | `/api/solana/dex/pools` | `page` | Top Solana DEX pools |
| GET | `/api/solana/dex/volume` | - | Solana DEX volume stats |
| GET | `/api/solana/validators` | `include_delinquent`, `limit` | Validator rankings |
| GET | `/api/solana/tps` | - | Current TPS |
| GET | `/api/solana/supply` | - | SOL supply breakdown |
| GET | `/api/solana/staking` | - | Staking statistics |
| GET | `/api/solana/programs/top` | `limit` | Top Solana programs by usage |
| GET | `/api/solana/nft/collections` | `limit` | Top Solana NFT collections |
| GET | `/api/solana/new-tokens` | `limit` | Recently created SPL tokens |
| GET | `/api/solana/memecoins` | `limit` | Trending memecoins on Solana |
| GET | `/api/solana/price-vs/:token` | `vs` | - |
| GET | `/api/solana/tokens/strict` | - | - |
| GET | `/api/solana/tokens/popular` | - | - |
| GET | `/api/solana/popular/prices` | - | - |
| GET | `/api/solana/top-tokens` | - | - |
| GET | `/api/solana/search` | `q` | - |

### depin

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/depin/projects` | - | All DePIN projects |
| GET | `/api/depin/project/:slug` | - | Single project detail |
| GET | `/api/depin/categories` | - | Project categories |
| GET | `/api/depin/metrics` | - | Aggregate DePIN metrics |
| GET | `/api/depin/category/:category` | - | - |

### exchanges

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/exchanges` | - | Exchange rankings by trust score (CoinGecko) |
| GET | `/api/exchanges/list` | - | Ranked list of exchanges (CoinCap) |
| GET | `/api/exchanges/rates` | - | Conversion rates |
| GET | `/api/exchanges/rates/:id` | - | Single rate |
| GET | `/api/exchanges/bybit/insurance` | `coin` | Bybit insurance fund history |
| GET | `/api/exchanges/bybit/risk-limit` | `category`, `symbol` | Bybit risk limits for a symbol |
| GET | `/api/exchanges/deribit/index` | `currency` | Deribit index prices |
| GET | `/api/exchanges/coincap/candles` | `base`, `exchange`, `interval`, `quote` | CoinCap candles for exchange |
| GET | `/api/exchanges/okx/spot` | - | - |
| GET | `/api/exchanges/okx/ticker/:instId` | - | - |
| GET | `/api/exchanges/okx/instruments` | `type` | - |
| GET | `/api/exchanges/okx/funding/:instId` | - | - |
| GET | `/api/exchanges/okx/mark-price` | `instId`, `type` | - |
| GET | `/api/exchanges/bybit/spot` | - | - |
| GET | `/api/exchanges/deribit/funding/:instrument` | - | - |
| GET | `/api/exchanges/:id/markets` | - | Markets on an exchange |
| GET | `/api/exchanges/:id` | - | Single exchange detail |

### nft

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/nft/top` | `chain`, `limit`, `sortBy` | Top NFT collections by volume |
| GET | `/api/nft/trending` | `chain`, `limit`, `period` | Trending collections |
| GET | `/api/nft/collection/:id` | `chain` | Single collection stats |
| GET | `/api/nft/activity/:id` | `chain`, `limit`, `types` | Collection activity feed |
| GET | `/api/nft/bids/:id` | `chain`, `limit` | Top bids for a collection |
| GET | `/api/nft/listings/:id` | `chain`, `limit` | Top listings for a collection |
| GET | `/api/nft/search` | `chain`, `limit`, `q` | Search NFT collections |
| GET | `/api/nft/user/:address` | `chain`, `limit` | User NFT portfolio |
| GET | `/api/nft/overview` | - | NFT market overview (DeFi Llama) |
| GET | `/api/nft/chains/:chain` | - | NFT collections by chain |
| GET | `/api/nft/chart/:slug` | - | NFT collection floor/volume chart |
| GET | `/api/nft/marketplaces` | - | NFT marketplace volume rankings |
| GET | `/api/nft/list` | `page`, `per_page` | CoinGecko NFT list |
| GET | `/api/nft/detail/:id` | - | CoinGecko NFT detail |
| GET | `/api/nft/market-chart/:id` | `days` | CoinGecko NFT market chart |
| GET | `/api/nft/trending-cg` | - | CoinGecko trending NFTs |
| GET | `/api/nft/stats/:id` | `chain` | - |

### whales

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/whales/transactions` | `chain`, `limit`, `min_usd`, `type` | Recent whale transactions (>$100K) |
| GET | `/api/whales/transactions/:symbol` | `limit`, `min_usd` | Whale txs for specific token |
| GET | `/api/whales/alerts` | `limit`, `severity`, `type` | Generated whale alerts |
| GET | `/api/whales/smart-money` | `limit` | Smart money movement tracker |
| GET | `/api/whales/smart-money/:token` | `limit` | Smart money trades for token |
| GET | `/api/whales/exchange-flows` | - | Exchange deposit/withdrawal flows |
| GET | `/api/whales/exchange-flows/:symbol` | - | Token exchange flows |
| GET | `/api/whales/wallets/top/:chain` | - | Top wallets by holdings |
| GET | `/api/whales/wallets/:address/track` | - | Track a wallet (add to watchlist) |
| GET | `/api/whales/wallets/:address` | - | Wallet profile & activity |
| GET | `/api/whales/accumulation/:symbol` | - | Accumulation/distribution signal |
| GET | `/api/whales/dormant` | - | Recently active dormant wallets |
| GET | `/api/whales/btc/latest` | `limit` | Recent large BTC transactions |
| GET | `/api/whales/btc/mempool` | - | BTC mempool data |
| GET | `/api/whales/stats/bitcoin` | - | - |
| GET | `/api/whales/stats/ethereum` | - | - |
| GET | `/api/whales/stats/:chain` | - | Blockchair chain stats |
| GET | `/api/whales/address/:chain/:address` | - | Address balance lookup |
| GET | `/api/whales/eth/richlist` | - | Top ETH holders |
| GET | `/api/whales/eth/holders/:address` | `offset`, `page` | Token top holders |
| GET | `/api/whales/eth/transfers/:address` | `startblock` | Recent large ETH transfers |
| GET | `/api/whales/charts/price` | `timespan` | - |
| GET | `/api/whales/charts/hashrate` | `timespan` | - |
| GET | `/api/whales/charts/difficulty` | `timespan` | - |
| GET | `/api/whales/charts/transactions` | `timespan` | - |
| GET | `/api/whales/charts/:name` | `rollingAverage`, `timespan` | Blockchain.info chart data |
| GET | `/api/whales/overview` | - | Aggregate whale overview |

### gmgn

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/gmgn/wallets` | `category`, `chain`, `limit`, `sort` | Wallet leaderboard (sorted, filtered) |
| GET | `/api/gmgn/trades` | `chain`, `limit` | Simulated trade events from holdings data |
| GET | `/api/gmgn/categories` | - | Category summary with PnL + winrates |

### staking

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/staking/overview` | - | Comprehensive staking dashboard |
| GET | `/api/staking/yields` | `chain`, `limit`, `minTvl` | Staking yields across networks |
| GET | `/api/staking/yield/:token` | - | Staking yield for specific token |
| GET | `/api/staking/validators/:chain` | - | Validator set for a chain |
| GET | `/api/staking/calculator` | - | Staking rewards calculator |
| GET | `/api/staking/liquid-staking` | `chain`, `limit` | Liquid staking protocol comparison |
| GET | `/api/staking/restaking` | - | Restaking (EigenLayer) metrics |
| GET | `/api/staking/history/:token` | - | Historical staking rate |
| GET | `/api/staking/eth/validators` | - | ETH validator queue |
| GET | `/api/staking/eth/epoch` | - | Latest epoch info |
| GET | `/api/staking/eth/network` | - | ETH 2.0 network stats |
| GET | `/api/staking/eth/validator/:id` | - | Validator detail |
| GET | `/api/staking/eth/attestations/:id` | - | Validator attestation performance |
| GET | `/api/staking/eth/rated` | `window` | Rated.network validator overview |
| GET | `/api/staking/eth/operators` | `size`, `window` | Top staking operators |
| GET | `/api/staking/eth/metrics` | - | Network-level staking metrics |
| GET | `/api/staking/liquid` | - | Liquid staking protocols (legacy) |
| GET | `/api/staking/protocols` | - | Raw liquid staking protocols (legacy) |

### calendar

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/calendar/events` | - | Upcoming hot crypto events |
| GET | `/api/calendar/coin/:symbol` | - | Events for a specific coin |
| GET | `/api/calendar/categories` | - | Event categories |
| GET | `/api/calendar/category/:id` | - | Events by category |
| GET | `/api/calendar/coins` | - | Coins with upcoming events |
| GET | `/api/calendar/paprika/:coinId` | - | CoinPaprika events for a coin |
| GET | `/api/calendar/aggregate` | - | Aggregated events from all sources |

### oracles

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/oracles/chainlink/feeds` | - | Chainlink mainnet price feeds |
| GET | `/api/oracles/chainlink/all` | - | All Chainlink feed directories |
| GET | `/api/oracles/dia/quote/:symbol` | - | DIA oracle price quote |
| GET | `/api/oracles/dia/assets` | - | DIA asset list |
| GET | `/api/oracles/dia/supply/:symbol` | - | DIA circulating supply |
| GET | `/api/oracles/pyth/feeds` | - | Pyth Network feed IDs |
| POST | `/api/oracles/pyth/prices` | - | Pyth latest prices (POST ids[]) |

### unlocks

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/unlocks/upcoming` | `days` | Upcoming token unlocks (?days=30) |
| GET | `/api/unlocks/token/:symbol` | - | Unlock schedule for token |
| GET | `/api/unlocks/calendar` | `days` | Calendar view of unlocks |
| GET | `/api/unlocks/large` | `days`, `threshold` | Large unlocks (>$10M) |
| GET | `/api/unlocks/impact/:symbol` | - | Unlock price impact analysis |
| GET | `/api/unlocks/cliff` | `days` | Upcoming cliff unlocks |
| GET | `/api/unlocks/vesting/:symbol` | - | Full vesting schedule |
| GET | `/api/unlocks/protocols` | - | All protocols with emission data |
| GET | `/api/unlocks/protocol/:name` | - | Emission schedule for a protocol |
| GET | `/api/unlocks/supply/:name` | - | Protocol supply breakdown |
| GET | `/api/unlocks/tracked` | - | Tracked major protocol emissions |

### etf

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/etf/btc` | - | BTC spot ETF quotes (all issuers) |
| GET | `/api/etf/eth` | - | ETH spot ETF quotes (all issuers) |
| GET | `/api/etf/overview` | - | Combined BTC + ETH ETF dashboard |
| GET | `/api/etf/chart/:ticker` | `interval`, `range` | Historical ETF price chart |
| GET | `/api/etf/premiums` | - | ETF premium/discount estimates |
| GET | `/api/etf/flows/btc` | - | BTC ETF flow data (CoinGlass) |
| GET | `/api/etf/flows/eth` | - | ETH ETF flow data (CoinGlass) |
| GET | `/api/etf/tickers` | - | All tracked ETF tickers |

### portfolio

| Method | Path | Query parameters | Description |
|---|---|---|---|
| POST | `/api/portfolio/calculate` | - | Full PnL portfolio calculation |
| POST | `/api/portfolio/analyze` | - | Deep portfolio analysis |
| POST | `/api/portfolio/optimize` | - | Portfolio optimization suggestions |
| POST | `/api/portfolio/risk` | - | Portfolio risk assessment (VaR, Sharpe, etc.) |
| POST | `/api/portfolio/correlation` | - | Correlation matrix for assets |
| POST | `/api/portfolio/backtest` | - | Historical portfolio backtest |
| GET | `/api/portfolio/wallet/:address` | - | Auto-detect portfolio from wallet |
| POST | `/api/portfolio/value` | - | Portfolio valuation (post holdings) |
| GET | `/api/portfolio/volatility/:id` | `days`, `vs` | Volatility & risk metrics for a coin |
| POST | `/api/portfolio/diversification` | - | Diversification score for a portfolio |

### social

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/social/stats/:symbol` | - | Aggregated social stats for a coin |
| GET | `/api/social/trending` | `limit` | Trending coins on social media |
| GET | `/api/social/volume/:symbol` | `days` | Social volume (mention count) over time |
| GET | `/api/social/sentiment/:symbol` | - | Social sentiment analysis |
| GET | `/api/social/influencers/:symbol` | `limit` | Top social influencers for a coin |
| GET | `/api/social/reddit/:symbol` | - | Reddit activity metrics |
| GET | `/api/social/github/:symbol` | - | GitHub development activity |
| GET | `/api/social/correlation` | `days`, `symbol` | Social vs price correlation analysis |
| GET | `/api/social/profile/:id` | - | Social profile for a coin |
| GET | `/api/social/profiles` | `ids` | Batch social profiles (?ids=bitcoin,ethereum) |
| GET | `/api/social/fear-greed` | `days` | Fear & Greed Index |
| GET | `/api/social/fear-greed/history` | `limit` | Fear & Greed history |
| GET | `/api/social/lunar/top` | `limit`, `sort` | Top coins by social volume |
| GET | `/api/social/lunar/feed/:symbol` | `limit` | LunarCrush social feed |
| GET | `/api/social/lunar/:symbol` | - | LunarCrush metrics for a coin |
| GET | `/api/social/cc/history/:coinId` | `limit` | CryptoCompare social history |
| GET | `/api/social/cc/:coinId` | - | CryptoCompare social stats |
| GET | `/api/social/dashboard` | - | Aggregate social dashboard |

### news-aggregator

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/news-feed/latest` | - | Latest aggregated news |
| GET | `/api/news-feed/search` | - | Search news articles |
| GET | `/api/news-feed/breaking` | - | Breaking news |
| GET | `/api/news-feed/trending` | - | Trending topics & articles |
| GET | `/api/news-feed/category/:cat` | - | News by category |
| GET | `/api/news-feed/homepage` | - | Homepage bundle (latest + breaking + trending) |
| GET | `/api/news-feed/sources` | - | Available news sources |
| GET | `/api/news-feed/categories` | - | Available categories |

### anomaly

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/anomalies` | `asset`, `limit`, `severity`, `type` | Recent anomaly events with filtering |
| GET | `/api/anomalies/stats` | - | Detection engine statistics |
| GET | `/api/anomalies/types` | - | - |
| GET | `/api/anomalies/config` | - | - |
| GET | `/api/anomalies/stream` | - | Server-Sent Events for real-time anomalies |

### search

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/search/smart` | `chain`, `limit`, `minRelevance`, `q`, `timeRange`, `types` | Unified semantic search across all data |
| GET | `/api/search/nlq` | `q` | Natural language query with AI-generated answer |
| GET | `/api/search/suggest` | `q` | Fast autocomplete suggestions |

### export

| Method | Path | Query parameters | Description |
|---|---|---|---|
| POST | `/api/admin/export` | - | Trigger a full export |
| GET | `/api/admin/export/status` | - | Get status of current / recent exports |
| GET | `/api/admin/export/tables` | - | List all exportable BigQuery tables |
| GET | `/api/admin/export/manifest/:id` | - | Fetch a specific manifest by export ID |

### crypto-vision

| Method | Path | Query parameters | Description |
|---|---|---|---|
| GET | `/api/crypto-vision/leaderboard/:groupId` | `timeframe`, `type` | Group leaderboard |
| GET | `/api/crypto-vision/profile/:username` | - | Caller profile |
| GET | `/api/crypto-vision/trending` | `limit`, `timeframe` | Trending tokens |
| GET | `/api/crypto-vision/group/:groupId/stats` | `timeframe` | Group statistics |
| GET | `/api/crypto-vision/calls/:groupId` | `limit`, `type` | Group calls feed |
| GET | `/api/crypto-vision/caller/:userId/calls` | `groupId`, `limit` | Caller's calls |
| GET | `/api/crypto-vision/health` | - | Bot health check |

### keys

| Method | Path | Query parameters | Description |
|---|---|---|---|
| POST | `/api/keys` | - | Generate a new API key (admin-only) |
| GET | `/api/keys/usage` | - | Check usage stats for the current key |

