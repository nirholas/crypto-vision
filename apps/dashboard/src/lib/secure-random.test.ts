import { describe, it, expect, vi, afterEach } from 'vitest';
import { randomBytes, randomHex, randomBase64Url, randomInt } from './secure-random';

describe('secure-random', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('randomBytes returns the requested length and differs between calls', () => {
    const a = randomBytes(32);
    const b = randomBytes(32);
    expect(a).toHaveLength(32);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
  });

  it('randomHex returns 2 hex characters per byte', () => {
    expect(randomHex(16)).toMatch(/^[0-9a-f]{32}$/);
  });

  it('randomBase64Url returns url-safe characters without padding', () => {
    const token = randomBase64Url(32);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomBase64Url(32)).not.toBe(token);
  });

  it('randomInt stays in range and covers every value', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const n = randomInt(62);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(62);
      seen.add(n);
    }
    expect(seen.size).toBe(62);
  });

  it('randomInt rejects invalid bounds', () => {
    expect(() => randomInt(0)).toThrow(RangeError);
    expect(() => randomInt(1.5)).toThrow(RangeError);
  });

  it('never calls Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    randomHex(8);
    randomBase64Url(8);
    randomInt(10);
    expect(spy).not.toHaveBeenCalled();
  });
});
