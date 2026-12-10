/**
 * Encryption key for stored exchange credentials (AES-256-GCM)
 *
 * EXCHANGE_ENCRYPTION_KEY may be 64 hex characters (a raw 256-bit key), a
 * 32-byte string (used as is, as earlier releases did), or any other string,
 * which is stretched to 256 bits with SHA-256. When it is not set the key is a
 * random per-process value, so credentials are never protected by a key that
 * ships in the source code.
 */

import crypto from 'crypto';

export function resolveExchangeKey(env: Record<string, string | undefined>): Buffer {
  const configured = env.EXCHANGE_ENCRYPTION_KEY;
  if (!configured) {
    return crypto.randomBytes(32);
  }
  if (/^[0-9a-fA-F]{64}$/.test(configured)) {
    return Buffer.from(configured, 'hex');
  }
  if (Buffer.byteLength(configured, 'utf8') === 32) {
    return Buffer.from(configured, 'utf8');
  }
  return crypto.createHash('sha256').update(configured, 'utf8').digest();
}
