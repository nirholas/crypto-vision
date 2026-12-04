/**
 * Tests for lib/find-up.ts: locating project files from a module's own
 * directory, whichever layout the module is running from.
 *
 * A route file sits at src/routes/ when run with tsx and at dist/src/routes/
 * once compiled, so a fixed "../../agents/src" resolves in only one of them.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findUp } from "../../src/lib/find-up.js";

let root: string;

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "cv-find-up-"));
    mkdirSync(join(root, "agents", "src"), { recursive: true });
    writeFileSync(join(root, "agents", "src", "example.json"), "{}");
    mkdirSync(join(root, "src", "routes"), { recursive: true });
    mkdirSync(join(root, "dist", "src", "routes"), { recursive: true });
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

describe("findUp", () => {
    it("finds agents/src from the source layout (src/routes)", () => {
        expect(findUp(join(root, "src", "routes"), "agents/src")).toBe(join(root, "agents", "src"));
    });

    it("finds agents/src from the compiled layout (dist/src/routes)", () => {
        expect(findUp(join(root, "dist", "src", "routes"), "agents/src")).toBe(join(root, "agents", "src"));
    });

    it("returns the nearest match when several ancestors contain the target", () => {
        mkdirSync(join(root, "dist", "agents", "src"), { recursive: true });

        expect(findUp(join(root, "dist", "src", "routes"), "agents/src")).toBe(join(root, "dist", "agents", "src"));
    });

    it("returns null when no ancestor contains the target", () => {
        expect(findUp(join(root, "src", "routes"), "no-such-directory/anywhere")).toBeNull();
    });

    it("locates the real agent definitions from the routes directory of this repository", () => {
        const routesDir = resolve(__dirname, "../../src/routes");

        expect(findUp(routesDir, "agents/src")).toBe(resolve(__dirname, "../../agents/src"));
    });
});

describe("agent loaders", () => {
    it.each(["src/routes/agents.ts", "src/lib/agents.ts"])(
        "%s resolves the agents directory by walking up, not with a fixed relative path",
        (file) => {
            const source = readFileSync(resolve(__dirname, "../..", file), "utf-8");

            expect(source).toContain('findUp(import.meta.dirname, "agents/src")');
        },
    );
});
