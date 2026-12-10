import { describe, it, expect, vi } from 'vitest';
import { resolveAuthSecret, MIN_AUTH_SECRET_LENGTH } from './auth-secret';

const logger = () => ({ warn: vi.fn(), error: vi.fn() });
const decode = (key: Uint8Array) => new TextDecoder().decode(key);

describe('resolveAuthSecret', () => {
  it('uses AUTH_SECRET when it is at least 32 characters', () => {
    const log = logger();
    const secret = 'a'.repeat(MIN_AUTH_SECRET_LENGTH);
    expect(decode(resolveAuthSecret({ AUTH_SECRET: secret }, log))).toBe(secret);
    expect(log.warn).not.toHaveBeenCalled();
    expect(log.error).not.toHaveBeenCalled();
  });

  it('falls back to JWT_SECRET', () => {
    const secret = 'b'.repeat(40);
    expect(decode(resolveAuthSecret({ JWT_SECRET: secret }, logger()))).toBe(secret);
  });

  it('keeps a short configured secret but warns', () => {
    const log = logger();
    expect(decode(resolveAuthSecret({ AUTH_SECRET: 'short' }, log))).toBe('short');
    expect(log.warn).toHaveBeenCalledOnce();
  });

  it('never returns the old published default when nothing is configured', () => {
    const log = logger();
    const key = resolveAuthSecret({}, log);
    expect(key.length).toBeGreaterThanOrEqual(MIN_AUTH_SECRET_LENGTH);
    expect(decode(key)).not.toBe('your-secret-key-min-32-chars-long!');
    expect(log.warn).toHaveBeenCalledOnce();
  });

  it('generates a different random key per call and logs an error in production', () => {
    const log = logger();
    const a = resolveAuthSecret({ NODE_ENV: 'production' }, log);
    const b = resolveAuthSecret({ NODE_ENV: 'production' }, log);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
    expect(log.error).toHaveBeenCalledTimes(2);
  });

  it('stays quiet during next build', () => {
    const log = logger();
    resolveAuthSecret({ NEXT_PHASE: 'phase-production-build' }, log);
    expect(log.warn).not.toHaveBeenCalled();
    expect(log.error).not.toHaveBeenCalled();
  });
});
