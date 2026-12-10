# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Crypto Vision, please report it responsibly:

1. **Do not** open a public GitHub issue
2. Email **nirholas@users.noreply.github.com** with:
   - Description of the vulnerability
   - Steps to reproduce
   - Potential impact assessment
   - Suggested fix (if any)
3. You will receive acknowledgment within 48 hours
4. A fix will be developed and released before public disclosure

---

## Supported Versions

| Version | Supported |
|---------|-----------|
| `main` branch (latest) | Yes |
| Tagged releases | Yes |
| Older commits | No |

---

## Security Architecture

### Authentication & Authorization

- **API Key Authentication** — optional `x-api-key` header on all `/api/*` routes
- **Rate Limiting** — 200 requests/minute per IP (configurable)
- **Request Timeouts** — 30s for API routes, 60s for AI routes
- **CORS** — configurable origin allowlist, open in development

### Transport Security

- **HTTPS enforced** in production (Cloud Run terminates TLS)
- **HSTS** headers with 1-year max-age
- **CSP** (Content Security Policy) — restricts script/style sources
- **X-Frame-Options** — DENY (clickjacking protection)
- **X-Content-Type-Options** — nosniff (MIME sniffing protection)

### Input Validation

- **Zod schemas** validate all request parameters at route level
- **SQL parameterization** — Drizzle ORM prevents SQL injection
- **Path traversal** — no user-controlled file paths
- **Query parameter sanitization** — numeric bounds enforced on pagination

### Secret Management

| Environment | Method |
|-------------|--------|
| Development | `.env` file (git-ignored) |
| Production (GCP) | Secret Manager with IAM-scoped access |
| CI/CD | Cloud Build substitution variables |

### Secrets Hygiene

- **Never log secrets** — Pino logger excludes sensitive fields
- **Never commit secrets** — `.env` is in `.gitignore`
- **Push protection** — GitHub secret scanning blocks pushes containing API keys
- **Key rotation** — external API keys should be rotated quarterly

### Dependency Security

- Dependencies are pinned with `package-lock.json`
- `npm audit` should be run periodically
- Critical vulnerabilities must be patched within 7 days

---

## Crypto-Specific Security

### API Key Exposure

The API proxies requests to upstream services (CoinGecko, DeFiLlama, etc.). API keys for these services are:
- Stored in environment variables, never in code
- Not included in API responses
- Not logged in structured logs

### Token Security Scanning

The `/api/security/` endpoints integrate GoPlus Security for:
- Honeypot detection
- Hidden tax/fee detection
- Owner privilege analysis
- Phishing contract identification

 

- **Wallet isolation** — each agent role uses separate wallets
- **Fund limits** — configurable maximum SOL per wallet
- **Emergency exit** — sentinel agent monitors for threats, can trigger full exit
- **Anti-detection** — wallet fingerprint diversity prevents Sybil flagging
- **Profit sweeping** — automatic profit consolidation to master wallet
- **Audit logging** — all transactions logged with full context
- **Risk manager** — portfolio-level risk limits enforced before trades

### Solana RPC Security

- RPC endpoints configured via environment variables
- Connection pool with health checks and automatic failover
- No private keys transmitted over RPC (signing is local)

---

## Infrastructure Security

### Cloud Run

- Containers run as non-root `node` user
- Health check endpoint at `/health` (30s interval)
- Minimum 2 instances for availability
- Memory/CPU limits enforced (2Gi / 4 CPU)

### Kubernetes

- Network policies restrict pod-to-pod traffic
- Pod security policies enforce non-root containers
- Secrets mounted as volumes, not environment variables
- Pod disruption budgets prevent simultaneous eviction

### Database

- PostgreSQL connections use SSL in production
- Database credentials stored in Secret Manager
- Drizzle ORM prevents SQL injection
- Migrations tracked and versioned

---

## Incident Response

1. **Detect** — monitoring alerts, user reports, or automated scanning
2. **Assess** — determine scope and severity
3. **Contain** — isolate affected components
4. **Fix** — develop and deploy patch
5. **Communicate** — notify affected users if data was compromised
6. **Review** — post-incident review and prevention measures

---

## Security Headers Reference

Applied globally in `src/index.ts`:

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 0
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

<!-- pq-crypto:start -->
## Cryptography and post-quantum readiness

Reviewed 2026-12-10 against NIST FIPS 203 (ML-KEM), FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA), NIST IR 8547 and NSA CNSA 2.0.

| Area | What this repository uses | Quantum status |
|---|---|---|
| Transport (Node.js) | TLS comes from the OpenSSL bundled with Node. `engines.node` is `^22.20.0 \|\| >=24.5.0`. TLS certificate verification is never disabled anywhere in the code. | Node 22.20+ and 24.5+ bundle OpenSSL 3.5, which offers the hybrid X25519MLKEM768 key exchange (X25519 plus ML-KEM-768, FIPS 203) by default. Node 18 and 20 are end of life and bundle OpenSSL 3.0, which cannot negotiate it. |
| Container images | The API image (`Dockerfile`) is `node:22-trixie-slim` (Debian 13, OpenSSL 3.5). The other images are Alpine and use Node's bundled OpenSSL. `Dockerfile.train` stays on the CUDA 12.4 Ubuntu 22.04 base because NVIDIA publishes no newer tag for that toolkit (training only, no network service). | Debian 13 system TLS clients can negotiate X25519MLKEM768. Debian 12 (`node:22-slim`) and Ubuntu 22.04 ship OpenSSL 3.0 and cannot. |
| Client SDKs | The Go SDKs declare Go 1.24; the Rust SDK uses the TLS crates in its `Cargo.toml`; the Python examples use the OpenSSL of the Python they run on. | Go 1.24 and later enable X25519MLKEM768 by default. Current rustls 0.23 with aws-lc-rs offers it; native-tls and Python follow the system OpenSSL (3.5 or later needed). |
| Session and MCP hosting tokens | HS256 JWTs (`jose` in the dashboard, `jsonwebtoken` in `packages/mcp-server/hosting`). Verification pins HS256, so `alg: none` and algorithm confusion are rejected. The signing secret comes from `AUTH_SECRET` / `JWT_SECRET`; a secret under 32 characters logs a warning, and when none is set a random per-process secret is used. No secret is shipped in the source. | Symmetric (HMAC-SHA-256), so not affected by Shor's algorithm. A 256-bit secret keeps its margin against Grover. |
| API keys, bearer tokens, nonces and ids | Dashboard and news API keys, the sweep service bearer token (32 bytes), Permit2 nonces (256 bits), the ENS commit secret (32 bytes), x402 payment references and session ids come from Web Crypto `getRandomValues` or `node:crypto` `randomBytes`. | CSPRNG output, not predictable. `Math.random` remains only for visual effects, component ids and rate-limit set members, which are not secrets. |
| Stored exchange credentials | AES-256-GCM with a random 12 byte nonce, key from `EXCHANGE_ENCRYPTION_KEY` (64 hex characters, a 32 byte string, or any string stretched with SHA-256). Without it a random per-process key is used. | AES-256 keeps its margin against Grover's search. |
| Passwords | bcrypt (12 rounds) for MCP hosting accounts. | Memory-hard or iterated hashing, not affected by Shor's algorithm. |
| Webhook and exchange request signing | HMAC-SHA-256 for outgoing webhooks, Binance, OKX and Coinbase request signing; HMAC-SHA-512 for Kraken, as that exchange requires. | Symmetric MACs, not affected by Shor's algorithm. |
| Wallet signatures | Sign-In with Ethereum (EIP-4361) and x402 / Permit2 / ERC-8004 messages are verified with `viem` and `ethers` (secp256k1 ECDSA). This repository only verifies signatures made by users' wallets and never owns both ends of an asymmetric exchange, so there is no application-level signature or key exchange to co-sign with ML-DSA or ML-KEM. | Quantum-vulnerable until Ethereum moves to a post-quantum scheme. |
| Solana keys | Solana accounts and transactions are signed with Ed25519. | Quantum-vulnerable. NIST IR 8547 deprecates EdDSA after 2030 and disallows it after 2035. Account keys can only move to a post-quantum scheme through a Solana protocol change; this repository will follow one when it ships. |
| EVM keys | EVM accounts and transactions are signed with secp256k1 ECDSA. Generated wallets use `viem`'s `generatePrivateKey` (CSPRNG). The x402 CLI prints a newly generated key once on request and never writes it to disk; keys are read from environment variables and are not logged. | Quantum-vulnerable, on the same IR 8547 dates as ECDSA. Only an Ethereum protocol change (for example account abstraction with a post-quantum verifier) can move account keys. |

Dates that apply: NIST IR 8547 (final, October 2026) deprecates quantum-vulnerable signatures and key establishment (RSA, ECDSA, EdDSA, ECDH) after 2030 and disallows them after 2035, and disallows 112-bit symmetric ciphers in 2030. CNSA 2.0 requires quantum-resistant algorithms in new US National Security System acquisitions from 2027-01-01. AES-256 and SHA-256 or stronger keep their security margin against quantum search.

Report a weakness in this section the same way as any other vulnerability. To re-run the scan: `node scripts/pq-scan.mjs <path-to-this-repo>` from [nirholas/three.ws](https://github.com/nirholas/three.ws).
<!-- pq-crypto:end -->
