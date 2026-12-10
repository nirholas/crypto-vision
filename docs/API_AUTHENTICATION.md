# API Authentication

> Complete guide to API key authentication, tier-based rate limiting, and key management.

---

## Table of Contents

- [Overview](#overview)
- [Authentication Flow](#authentication-flow)
- [Tiers](#tiers)
- [API Key Configuration](#api-key-configuration)
  - [Static Keys](#static-keys)
  - [Dynamic Keys](#dynamic-keys)
  - [Admin Keys](#admin-keys)
- [Making Authenticated Requests](#making-authenticated-requests)
- [Rate Limit Headers](#rate-limit-headers)
- [Key Management API](#key-management-api)
- [Error Responses](#error-responses)

---

## Overview

Crypto Vision uses API key authentication with four tiers of access. Each tier provides different rate limits and feature access levels. Authentication is optional for public-tier access but required for higher rate limits and premium features.

**Source file:** `src/lib/auth.ts`

---

## Authentication Flow

```
Request arrives
     │
     ▼
Extract API key from:
  1. X-API-Key header
  2. Authorization: Bearer <key>
     │
     ├── No key found → assign "public" tier (30 rpm)
     │
     ├── Key found → validate:
     │     │
     │     ├── Check in-memory key store
     │     │     (seeded from API_KEYS env var)
     │     │
     │     ├── Check Redis (cv:keys:{key})
     │     │
     │     ├── Check admin keys
     │     │     (ADMIN_API_KEYS env var)
     │     │
     │     ├── Key valid → assign tier (basic/pro/enterprise)
     │     │
     │     └── Key invalid → 401 Unauthorized
     │
     ▼
Apply rate limit based on tier
     │
     ├── Within limit → proceed to route handler
     │
     └── Limit exceeded → 429 Too Many Requests
```

**Note:** keys are looked up in an in-memory map (then Redis). The tier changes only the rate limit; it does not gate any route.

---

## Tiers

| Tier | Rate Limit | Window | Key Required |
|---|---|---|---|
| `public` | 30 requests | 60s | No |
| `basic` | 200 requests | 60s | Yes |
| `pro` | 2,000 requests | 60s | Yes |
| `enterprise` | 10,000 requests | 60s | Yes |

The limits come from `TIER_LIMITS` in `src/lib/auth.ts`. Every route is available on every tier. Counting is per API key, or per client IP when no key is sent. AI routes additionally need a provider key configured on the server (see `docs/CONFIGURATION.md`).

---

## API Key Configuration

### Static Keys

Define API keys in the `API_KEYS` environment variable. Keys are comma-separated with an optional tier suffix:

```bash
# Format: key1:tier,key2:tier,key3
# Default tier is "basic" if not specified

API_KEYS=sk_prod_abc123:pro,sk_prod_def456:enterprise,sk_test_simple
```

**Examples:**

| Value | Key | Tier |
|---|---|---|
| `sk_prod_abc123:pro` | `sk_prod_abc123` | pro |
| `sk_prod_def456:enterprise` | `sk_prod_def456` | enterprise |
| `sk_test_simple` | `sk_test_simple` | basic (default) |

Static keys are loaded into memory at startup and don't require Redis.

### Dynamic Keys

Dynamic keys can be created at runtime via `POST /api/keys` and are stored in Redis:

```
Redis key: cv:keys:{api_key}
Value: { "key": "cv_basic_...", "tier": "basic", "createdAt": "2026-01-01T00:00:00.000Z" }
```

**Advantages of dynamic keys:**
- No restart required to add/remove keys
- Distributed across all instances (via Redis)
- Can be created/revoked programmatically
- Include creation timestamp for auditing

**Disadvantage:** Requires Redis to be available for authentication.

### Admin Keys

Admin keys are stored separately for security:

```bash
ADMIN_API_KEYS=sk_admin_xyz789,sk_admin_abc456
```

Admin keys:
- Are registered with the `pro` tier (2,000 rpm) unless the same key also appears in `API_KEYS` with another tier
- Can call `POST /api/keys`
- Are checked separately from regular keys
- Cannot be created dynamically (env var only)

---

## Making Authenticated Requests

Send the key in a header. The server does not read keys from the query string.

```bash
# X-API-Key header
curl -H "X-API-Key: sk_prod_abc123" \
  "http://localhost:8080/api/price?ids=bitcoin&vs_currencies=usd"

# Authorization Bearer
curl -H "Authorization: Bearer sk_prod_abc123" \
  "http://localhost:8080/api/price?ids=bitcoin&vs_currencies=usd"
```

Replace `http://localhost:8080` with the origin of your own deployment. This repository does not host a public instance.

### JavaScript/TypeScript Client

```typescript
const API_KEY = process.env.CRYPTO_VISION_API_KEY;

async function fetchPrices(): Promise<unknown> {
  const response = await fetch(
    'http://localhost:8080/api/price?ids=bitcoin&vs_currencies=usd',
    { headers: { 'X-API-Key': API_KEY, Accept: 'application/json' } },
  );

  if (response.status === 429) {
    const retryAfter = response.headers.get('Retry-After');
    throw new Error(`Rate limited. Retry after ${retryAfter}s`);
  }

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }

  return response.json();
}
```

---

## Rate Limit Headers

Rate-limited routes include these headers:

```
HTTP/1.1 200 OK
X-RateLimit-Limit: 200
X-RateLimit-Remaining: 195
X-RateLimit-Reset: 1709568060
X-RateLimit-Tier: basic
```

When the limit is exceeded the server answers 429 with a `Retry-After` header and this body:

```json
{
  "error": "RATE_LIMIT_EXCEEDED",
  "message": "Too many requests. Limit: 30 per 60s (tier: public)",
  "retryAfter": 45
}
```

### Header Reference

| Header | Description |
|---|---|
| `X-RateLimit-Limit` | Maximum requests allowed per window |
| `X-RateLimit-Remaining` | Remaining requests in the current window |
| `X-RateLimit-Reset` | Unix timestamp (seconds) when the current window resets |
| `X-RateLimit-Tier` | Tier the request was counted under |
| `Retry-After` | Seconds until the window resets (only on 429) |

---

## Key Management API

These endpoints are defined in `src/routes/keys.ts`.

### Create a Key (admin only)

**`POST /api/keys`**. Requires a key listed in `ADMIN_API_KEYS`. The JSON body is optional: `{"tier": "basic" | "pro" | "enterprise"}` (default `basic`).

```bash
curl -X POST \
  -H "X-API-Key: sk_admin_xyz789" \
  -H "Content-Type: application/json" \
  -d '{"tier": "pro"}' \
  http://localhost:8080/api/keys
```

Response (201):

```json
{
  "key": "cv_pro_<48 hex characters>",
  "tier": "pro",
  "rateLimit": 2000,
  "createdAt": "2026-01-01T00:00:00.000Z",
  "message": "Store this key securely - it cannot be retrieved again."
}
```

### Check Usage for the Current Key

**`GET /api/keys/usage`**. Returns the tier, limit and requests counted in the current 60 second window for the key that sent the request. Without a key it reports the `public` tier.

```bash
curl -H "X-API-Key: sk_prod_abc123" http://localhost:8080/api/keys/usage
```

There are no endpoints to list or delete keys. Keys created through `POST /api/keys` are stored in Redis (`cv:keys:<key>`) when Redis is available, and in memory otherwise.

---

## Error Responses

### 401 Unauthorized

Returned when a request includes an API key that is not recognized:

```json
{
  "error": "INVALID_API_KEY",
  "message": "The provided API key is not valid."
}
```

### 403 Forbidden

Returned when a non-admin key calls an admin endpoint:

```json
{
  "error": "FORBIDDEN",
  "message": "Admin access required."
}
```

### 429 Too Many Requests

Returned when the rate limit is exceeded. See the body and headers above.
