/**
 * Smart Money shared types and formatters.
 *
 * Client-safe: no Node built-ins, so client components can import the types
 * and formatting helpers without pulling the filesystem loader in
 * smart-money-data.ts into the browser bundle.
 */

// ─── Types ──────────────────────────────────────────────────

export type Chain = 'sol' | 'bsc';

export type WalletTag =
  | 'smart_degen'
  | 'launchpad_smart'
  | 'fresh_wallet'
  | 'snipe_bot'
  | 'live'
  | 'top_dev'
  | 'top_followed'
  | 'top_renamed';

export interface SmartWallet {
  wallet_address: string;
  address: string;
  last_active: number;
  realized_profit_1d: string;
  realized_profit_7d: string;
  realized_profit_30d: string;
  buy: number;
  buy_1d: number;
  buy_7d: number;
  buy_30d: number;
  sell: number;
  sell_1d: number;
  sell_7d: number;
  sell_30d: number;
  pnl_1d: string;
  pnl_7d: string;
  pnl_30d: string;
  txs: number;
  txs_1d: number;
  txs_7d: number;
  txs_30d: number;
  balance: string;
  eth_balance: string;
  sol_balance: string;
  trx_balance: string;
  monad_balance?: string;
  follow_count: number;
  remark_count: number;
  twitter_username: string;
  avatar: string | null;
  nickname: string | null;
  tags: string[];
  twitter_name: string | null;
  name: string | null;
}

export interface KOLWallet extends SmartWallet {
  twitter_description?: string;
  winrate_1d?: string;
  winrate_7d?: string;
  winrate_30d?: string;
  avg_cost_7d?: string;
  avg_cost_30d?: string;
  pnl_lt_minus_dot5_num_7d?: number;
  pnl_minus_dot5_0x_num_7d?: number;
  pnl_lt_2x_num_7d?: number;
  pnl_2x_5x_num_7d?: number;
  pnl_gt_5x_num_7d?: number;
  daily_profit_7d?: string;
  avg_holding_period_7d?: string;
  avg_holding_period_30d?: string;
  volume_7d?: string;
  volume_30d?: string;
  net_inflow_7d?: string;
  net_inflow_30d?: string;
}

export interface WalletDetail {
  twitter_bind: boolean;
  twitter_fans_num: number;
  twitter_username: string | null;
  twitter_name: string | null;
  ens: string | null;
  avatar: string | null;
  name: string | null;
  eth_balance: string;
  sol_balance: string;
  trx_balance: string;
  bnb_balance: string;
  balance: string;
  total_value: number;
  unrealized_profit: number;
  unrealized_pnl: number;
  realized_profit: number;
  pnl: number;
  pnl_1d: number;
  pnl_7d: number;
  pnl_30d: number;
  realized_profit_1d: number;
  realized_profit_7d: number;
  realized_profit_30d: number;
  winrate: number;
  buy: number;
  sell: number;
  buy_7d: number;
  sell_7d: number;
  buy_30d: number;
  sell_30d: number;
  token_num: number;
  profit_num: number;
  tags: string[];
  tag_rank: Record<string, number>;
  followers_count: number;
  avg_holding_peroid: string | null;
  risk?: unknown;
}

export interface TrendingToken {
  id: string;
  chain: string;
  address: string;
  name: string;
  symbol: string;
  logo: string;
  price: number;
  price_change_percent: number;
  price_change_percent1m: number;
  price_change_percent5m: number;
  price_change_percent1h: number;
  volume: number;
  liquidity: number;
  market_cap: number;
  total_supply: number;
  swaps: number;
  buys: number;
  sells: number;
  holder_count: number;
  top_10_holder_rate: number;
  open_timestamp: number;
  twitter_username: string | null;
  website: string | null;
  renounced_mint: number;
  renounced_freeze_account: number;
  burn_ratio: string;
  hot_level: number;
  smart_degen_count: number;
  renowned_count: number;
  sniper_count: number;
  rug_ratio: number | null;
  bundler_rate: number | null;
}

export interface DexTrade {
  dexName: string;
  chain: string;
  tradeCount: number;
  tradeCountChangeRate: number;
  tradeVolume: number;
  tradeVolumeChangeRate: number;
  traderCount: number;
  traderCountChangeRate: number;
  buyVolume: number;
  buyVolumeChangeRate: number;
  buyCount: number;
  sellVolume: number;
  sellVolumeChangeRate: number;
  sellCount: number;
  tokenStatsCreated: number;
  tokenStatsCreatedChangeRate: number;
}

export interface InterceptorStats {
  walletsBySmartMoney: number;
  walletsByLaunchpad: number;
  walletsByKOL: number;
  walletsBySniper: number;
  walletsByFreshWallet: number;
  walletsByLive: number;
  walletsByTopDev: number;
  walletsAll: number;
  tokensAll: number;
  urlsCaptured: number;
}

export interface ChainData {
  chain: Chain;
  interceptor: InterceptorStats;
  smartWallets: Record<WalletTag, SmartWallet[]>;
  walletDetails: Record<string, WalletDetail>;
  kolWallets: KOLWallet[];
  trending: TrendingToken[];
  dexTrades: DexTrade[];
  scannedAt: string;
}

// ─── Simulated Trade (for live feed) ────────────────────────

export interface SimulatedTrade {
  id: string;
  chain: Chain;
  wallet: string;
  walletLabel: string;
  action: 'buy' | 'sell' | 'first_buy' | 'sell_partial' | 'sell_all' | 'buy_more';
  token: string;
  tokenSymbol: string;
  tokenLogo: string;
  amount: number;
  marketCap: number;
  profit?: number;
  profitPercent?: number;
  tags: string[];
  timestamp: number;
  age: string;
}

// ─── Formatting ─────────────────────────────────────────────

export function formatUsd(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  if (Math.abs(value) >= 1) return `$${value.toFixed(2)}`;
  return `$${value.toFixed(4)}`;
}

export function formatPnl(pnl: string | number): string {
  const n = typeof pnl === 'string' ? parseFloat(pnl) : pnl;
  if (isNaN(n)) return 'n/a';
  const pct = n * 100;
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

export function formatProfit(value: string | number): string {
  const n = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(n)) return 'n/a';
  const sign = n >= 0 ? '+' : '';
  return `${sign}${formatUsd(n)}`;
}
