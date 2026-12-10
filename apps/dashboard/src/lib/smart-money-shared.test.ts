import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatPnl, formatProfit, formatUsd } from './smart-money-shared';

describe('smart-money-shared', () => {
  it('stays free of Node built-ins so client components can import it', () => {
    const source = readFileSync(join(__dirname, 'smart-money-shared.ts'), 'utf-8');
    expect(source).not.toMatch(/from\s+['"](node:)?(fs|path|os|child_process)(\/promises)?['"]/);
  });

  it('keeps the filesystem loader out of every client component import', () => {
    const dir = join(__dirname, '..', 'components', 'smart-money');
    const files = ['SmartMoneyGMGN', 'TradeFeed', 'TradeFlowNetwork', 'WalletRankings'];
    for (const name of files) {
      const source = readFileSync(join(dir, `${name}.tsx`), 'utf-8');
      expect(source, name).not.toMatch(/lib\/smart-money-data/);
    }
  });

  it('formats USD amounts with K and M suffixes', () => {
    expect(formatUsd(1_250_000)).toBe('$1.3M');
    expect(formatUsd(2_500)).toBe('$2.5K');
    expect(formatUsd(12.345)).toBe('$12.35');
    expect(formatUsd(0.00123)).toBe('$0.0012');
  });

  it('formats PnL ratios as signed percentages and flags unparseable values', () => {
    expect(formatPnl('0.5')).toBe('+50.0%');
    expect(formatPnl(-0.125)).toBe('-12.5%');
    expect(formatPnl('abc')).toBe('n/a');
  });

  it('formats profit with a sign and flags unparseable values', () => {
    expect(formatProfit('1500')).toBe('+$1.5K');
    expect(formatProfit(-2_000_000)).toBe('$-2.0M');
    expect(formatProfit('x')).toBe('n/a');
  });
});
