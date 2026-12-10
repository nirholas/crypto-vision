/**
 * JWT signing secret for the MCP hosting platform
 * @description Resolves the HS256 secret from the environment. A shipped default
 * would let anyone forge tokens, so when no secret is configured a random
 * per-process secret is generated instead (sessions then end on restart).
 */

import { randomBytes } from 'node:crypto';

/** HS256 needs a 256-bit key to match the strength of its SHA-256 MAC. */
export const MIN_JWT_SECRET_LENGTH = 32;

export interface JwtSecretLogger {
  warn(message: string, meta?: unknown): void;
  error(message: string, meta?: unknown): void;
}

export function resolveJwtSecret(
  env: Record<string, string | undefined>,
  logger: JwtSecretLogger
): string {
  const configured = env.JWT_SECRET;
  if (configured && configured.length >= MIN_JWT_SECRET_LENGTH) {
    return configured;
  }

  if (configured) {
    logger.warn(
      `JWT_SECRET is shorter than ${MIN_JWT_SECRET_LENGTH} characters. Use a random value of at least 32 bytes, for example: openssl rand -base64 48`
    );
    return configured;
  }

  const message =
    'JWT_SECRET is not set. Using a random per-process secret: issued tokens stop working when the process restarts and are not shared between instances. Set JWT_SECRET to a random value of at least 32 bytes.';
  if (env.NODE_ENV === 'production') {
    logger.error(message);
  } else {
    logger.warn(message);
  }
  return randomBytes(48).toString('base64url');
}
