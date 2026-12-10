/**
 * Secure random helpers
 *
 * Thin wrappers over the Web Crypto CSPRNG. Web Crypto is available in Node,
 * the Edge runtime and browsers, so these work in every runtime this app uses
 * (unlike node:crypto, which the Edge runtime does not provide).
 * Use them for tokens, API keys, session ids and nonces; never Math.random().
 */

export function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

/** Lowercase hex string of `byteLength` random bytes (2 * byteLength characters). */
export function randomHex(byteLength: number): string {
  return Array.from(randomBytes(byteLength), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** URL-safe base64 (no padding) of `byteLength` random bytes. */
export function randomBase64Url(byteLength: number): string {
  const binary = String.fromCharCode(...randomBytes(byteLength));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Uniform random integer in [0, max) without modulo bias (rejection sampling). */
export function randomInt(max: number): number {
  if (!Number.isInteger(max) || max <= 0 || max > 0x100000000) {
    throw new RangeError('max must be an integer between 1 and 2^32');
  }
  const limit = Math.floor(0x100000000 / max) * max;
  const word = new Uint32Array(1);
  do {
    crypto.getRandomValues(word);
  } while (word[0] >= limit);
  return word[0] % max;
}
