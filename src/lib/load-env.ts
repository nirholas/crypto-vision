/**
 * Crypto Vision — .env Loader
 *
 * Reads the `.env` file in the working directory into process.env so that
 * `cp .env.example .env && npm run dev` works without exporting variables by
 * hand. Import this module before anything that reads process.env: the logger,
 * the env validator and several sources capture their configuration at
 * import time.
 *
 * Rules:
 *  - A variable already present in the environment always wins over the file,
 *    so Docker, Cloud Run and CI configuration is never overridden.
 *  - Blank entries (`KEY=`) are skipped, so the empty placeholders shipped in
 *    `.env.example` leave code defaults in effect.
 *  - A missing file is not an error. Containers get their configuration from
 *    the orchestrator and ship no `.env` at all.
 *
 * @copyright 2024-2026 nirholas. All rights reserved.
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

/**
 * Apply the variables in an env file to process.env.
 *
 * @param path Absolute or relative path to the env file.
 * @returns The names of the variables that were set from the file.
 */
export function applyEnvFile(path: string): string[] {
  if (!existsSync(path)) return [];

  const parsed = parseEnv(readFileSync(path, "utf-8"));
  const applied: string[] = [];

  for (const [key, value] of Object.entries(parsed)) {
    if (value === undefined || value === "") continue;
    if (process.env[key] !== undefined) continue;
    process.env[key] = value;
    applied.push(key);
  }

  return applied;
}

applyEnvFile(resolve(process.cwd(), ".env"));
