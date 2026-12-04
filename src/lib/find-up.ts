/**
 * Crypto Vision — Upward Path Lookup
 *
 * Locates a file or directory by walking up from a starting directory.
 * Modules use it to reach project-level assets (such as `agents/src`) from
 * their own location: a file sits at `src/...` when run from source and at
 * `dist/src/...` once compiled, so a fixed number of `..` segments resolves
 * correctly in only one of the two layouts.
 *
 * @copyright 2024-2026 nirholas. All rights reserved.
 */

import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

/**
 * Find `target` in `from` or the nearest ancestor directory that contains it.
 *
 * @param from Directory to start from.
 * @param target Relative path to look for in each directory on the way up.
 * @returns The absolute path of the nearest match, or null when none exists.
 */
export function findUp(from: string, target: string): string | null {
  let dir = resolve(from);
  for (;;) {
    const candidate = resolve(dir, target);
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
