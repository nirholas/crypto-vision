/**
 * Smart Money Data Layer: BSC & SOL Wallet Intelligence
 *
 * Reads from the intercepted wallet JSON files (solwallets.json, bscwallets.json)
 * providing typed, pre-processed data for the Smart Money dashboard.
 *
 * Data sources: GMGN.ai smart money wallet rankings, KOL wallets,
 * trending tokens, DEX trade activity.
 *
 * Server-only: this module reads the wallet snapshots from disk. Types and
 * formatters that client components need live in ./smart-money-shared.
 */

import 'server-only';
import { readFile } from 'fs/promises';
import { join } from 'path';
import type {
  Chain,
  ChainData,
  KOLWallet,
  SimulatedTrade,
  SmartWallet,
  TrendingToken,
  WalletTag,
} from './smart-money-shared';

// ─── Cache ──────────────────────────────────────────────────

const cache = new Map<string, { data: ChainData; ts: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// ─── Loader ─────────────────────────────────────────────────

function emptyChainData(chain: Chain): ChainData {
  return {
    chain,
    interceptor: {
      walletsBySmartMoney: 0,
      walletsByLaunchpad: 0,
      walletsByKOL: 0,
      walletsBySniper: 0,
      walletsByFreshWallet: 0,
      walletsByLive: 0,
      walletsByTopDev: 0,
      walletsAll: 0,
      tokensAll: 0,
      urlsCaptured: 0,
    },
    smartWallets: {
      smart_degen: [],
      launchpad_smart: [],
      fresh_wallet: [],
      snipe_bot: [],
      live: [],
      top_dev: [],
      top_followed: [],
      top_renamed: [],
    },
    walletDetails: {},
    kolWallets: [],
    trending: [],
    dexTrades: [],
    scannedAt: new Date(0).toISOString(),
  };
}

async function loadChainData(chain: Chain): Promise<ChainData> {
  const cached = cache.get(chain);
  if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.data;

  const filename = chain === 'sol' ? 'solwallets.json' : 'bscwallets.json';
  const filePath = join(/*turbopackIgnore: true*/ process.cwd(), '..', '..', filename);

  let raw: string;
  try {
    raw = await readFile(filePath, 'utf-8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    // No snapshot has been captured for this chain: serve an empty dataset so
    // the page renders the other chain instead of failing outright.
    const empty = emptyChainData(chain);
    cache.set(chain, { data: empty, ts: Date.now() });
    return empty;
  }
  const json = JSON.parse(raw);

  const data: ChainData = {
    chain,
    interceptor: json.interceptor,
    smartWallets: json.smartMoney.wallets,
    walletDetails: json.smartMoney.walletDetails ?? {},
    kolWallets: json.kol?.wallets ?? [],
    trending: json.tokens?.trending ?? [],
    dexTrades: json.tokens?.dexTrades ?? [],
    scannedAt: json.meta?.finishedAt ?? new Date().toISOString(),
  };

  cache.set(chain, { data, ts: Date.now() });
  return data;
}

// ─── Public API ─────────────────────────────────────────────

export async function getSmartMoneyData(): Promise<{
  sol: ChainData;
  bsc: ChainData;
}> {
  const [sol, bsc] = await Promise.all([
    loadChainData('sol'),
    loadChainData('bsc'),
  ]);
  return { sol, bsc };
}

/**
 * Get all smart wallets across both chains, sorted by 7d realized profit.
 */
export function getAllSmartWallets(
  data: { sol: ChainData; bsc: ChainData },
  tag?: WalletTag,
): Array<SmartWallet & { chain: Chain }> {
  const wallets: Array<SmartWallet & { chain: Chain }> = [];

  for (const chain of ['sol', 'bsc'] as Chain[]) {
    const chainData = data[chain];
    if (tag) {
      const list = chainData.smartWallets[tag] ?? [];
      for (const w of list) wallets.push({ ...w, chain });
    } else {
      for (const [, list] of Object.entries(chainData.smartWallets)) {
        if (!Array.isArray(list)) continue;
        for (const w of list) wallets.push({ ...w, chain });
      }
    }
  }

  // Deduplicate by address
  const seen = new Set<string>();
  const unique = wallets.filter((w) => {
    const key = `${w.chain}:${w.address}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return unique.sort(
    (a, b) => parseFloat(b.realized_profit_7d) - parseFloat(a.realized_profit_7d),
  );
}

/**
 * Get KOL wallets across both chains, sorted by 7d profit.
 */
export function getAllKOLWallets(
  data: { sol: ChainData; bsc: ChainData },
): Array<KOLWallet & { chain: Chain }> {
  const wallets: Array<KOLWallet & { chain: Chain }> = [];

  for (const chain of ['sol', 'bsc'] as Chain[]) {
    for (const w of data[chain].kolWallets) {
      wallets.push({ ...w, chain });
    }
  }

  const seen = new Set<string>();
  return wallets
    .filter((w) => {
      const key = `${w.chain}:${w.address}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort(
      (a, b) => parseFloat(b.realized_profit_7d) - parseFloat(a.realized_profit_7d),
    );
}

/**
 * Get trending tokens across both chains, sorted by volume.
 */
export function getAllTrending(
  data: { sol: ChainData; bsc: ChainData },
): Array<TrendingToken & { chain: Chain }> {
  const tokens: Array<TrendingToken & { chain: Chain }> = [];
  for (const chain of ['sol', 'bsc'] as Chain[]) {
    for (const t of data[chain].trending) {
      tokens.push({ ...t, chain });
    }
  }
  return tokens.sort((a, b) => (b.volume || 0) - (a.volume || 0));
}

/**
 * Generate simulated live trades from the wallet + token data.
 * Creates a realistic-looking trade feed from the actual data.
 */
export function generateSimulatedTrades(
  data: { sol: ChainData; bsc: ChainData },
  count: number = 80,
): SimulatedTrade[] {
  const trades: SimulatedTrade[] = [];
  const actions: SimulatedTrade['action'][] = [
    'buy', 'sell', 'first_buy', 'sell_partial', 'sell_all', 'buy_more',
  ];

  for (const chain of ['sol', 'bsc'] as Chain[]) {
    const chainData = data[chain];
    const trending = chainData.trending;
    if (trending.length === 0) continue;

    // Collect all wallets with their labels
    const allWallets: Array<{ address: string; label: string; tags: string[] }> = [];
    for (const [, list] of Object.entries(chainData.smartWallets)) {
      if (!Array.isArray(list)) continue;
      for (const w of list) {
        allWallets.push({
          address: w.address,
          label: w.nickname || w.twitter_name || w.name || shortenAddress(w.address),
          tags: w.tags ?? [],
        });
      }
    }
    for (const w of chainData.kolWallets) {
      allWallets.push({
        address: w.address,
        label: w.twitter_name || w.nickname || shortenAddress(w.address),
        tags: w.tags ?? [],
      });
    }

    if (allWallets.length === 0) continue;

    const tradesPerChain = Math.floor(count / 2);
    const now = Date.now();

    for (let i = 0; i < tradesPerChain; i++) {
      const wallet = allWallets[i % allWallets.length];
      const token = trending[i % trending.length];
      const action = actions[i % actions.length];
      const elapsed = i * 3; // seconds ago

      const isSell = action === 'sell' || action === 'sell_partial' || action === 'sell_all';
      const profitPct = isSell ? (seededRandom(i + chain.charCodeAt(0)) * 600 - 100) : undefined;
      const amount = token.price * (seededRandom(i * 7) * 5 + 0.01);

      trades.push({
        id: `${chain}-${i}-${wallet.address.slice(0, 8)}`,
        chain,
        wallet: wallet.address,
        walletLabel: wallet.label,
        action,
        token: token.name,
        tokenSymbol: token.symbol,
        tokenLogo: token.logo || '',
        amount,
        marketCap: token.market_cap || 0,
        profit: profitPct !== undefined ? (amount * profitPct) / 100 : undefined,
        profitPercent: profitPct,
        tags: wallet.tags,
        timestamp: now - elapsed * 1000,
        age: formatAge(elapsed),
      });
    }
  }

  return trades.sort((a, b) => b.timestamp - a.timestamp).slice(0, count);
}

// ─── Helpers ────────────────────────────────────────────────

function shortenAddress(addr: string): string {
  if (addr.length <= 10) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function formatAge(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h`;
}

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 49297;
  return x - Math.floor(x);
}
