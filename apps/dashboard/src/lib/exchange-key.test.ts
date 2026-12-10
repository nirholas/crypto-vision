import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import { resolveExchangeKey } from './exchange-key';

describe('resolveExchangeKey', () => {
  it('decodes a 64 character hex key', () => {
    const hex = crypto.randomBytes(32).toString('hex');
    expect(resolveExchangeKey({ EXCHANGE_ENCRYPTION_KEY: hex }).toString('hex')).toBe(hex);
  });

  it('uses a 32 byte string as is', () => {
    const key = 'k'.repeat(32);
    expect(resolveExchangeKey({ EXCHANGE_ENCRYPTION_KEY: key }).toString('utf8')).toBe(key);
  });

  it('stretches any other string to 256 bits with SHA-256', () => {
    const key = resolveExchangeKey({ EXCHANGE_ENCRYPTION_KEY: 'a passphrase' });
    expect(key).toHaveLength(32);
    expect(key.toString('hex')).toBe(
      crypto.createHash('sha256').update('a passphrase').digest('hex')
    );
  });

  it('is never the key that used to ship in the source when nothing is configured', () => {
    const shipped = crypto.createHash('sha256').update('default-key-change-in-production').digest();
    const a = resolveExchangeKey({});
    const b = resolveExchangeKey({});
    expect(a).toHaveLength(32);
    expect(a.equals(shipped)).toBe(false);
    expect(a.equals(b)).toBe(false);
  });
});
