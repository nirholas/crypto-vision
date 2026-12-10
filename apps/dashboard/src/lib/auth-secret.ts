/**
 * Session signing secret
 *
 * Resolves the HS256 key used for session JWTs. A shipped default would let
 * anyone forge sessions, so when neither AUTH_SECRET nor JWT_SECRET is set a
 * random per-process key is generated and sessions end on restart.
 */

import { randomBytes } from './secure-random';

/** HS256 needs a 256-bit key to match the strength of its SHA-256 MAC. */
export const MIN_AUTH_SECRET_LENGTH = 32;

export interface AuthSecretLogger {
  warn(message: string): void;
  error(message: string): void;
}

export function resolveAuthSecret(
  env: Record<string, string | undefined>,
  logger: AuthSecretLogger = console
): Uint8Array {
  const configured = env.AUTH_SECRET || env.JWT_SECRET;
  const encoder = new TextEncoder();

  if (configured && configured.length >= MIN_AUTH_SECRET_LENGTH) {
    return encoder.encode(configured);
  }

  if (configured) {
    logger.warn(
      `AUTH_SECRET is shorter than ${MIN_AUTH_SECRET_LENGTH} characters. Use a random value of at least 32 bytes, for example: openssl rand -base64 48`
    );
    return encoder.encode(configured);
  }

  const message =
    'AUTH_SECRET is not set. Using a random per-process key: sessions end when the process restarts and are not shared between instances. Set AUTH_SECRET to a random value of at least 32 bytes.';
  // next build evaluates this module without runtime secrets; stay quiet then.
  if (env.NEXT_PHASE !== 'phase-production-build') {
    if (env.NODE_ENV === 'production') {
      logger.error(message);
    } else {
      logger.warn(message);
    }
  }
  return randomBytes(48);
}
