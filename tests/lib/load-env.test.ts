/**
 * Tests for lib/load-env.ts: the .env loader behind the README quick start.
 *
 * The quick start tells a new user to `cp .env.example .env`, edit it, and run
 * `npm run dev`. These tests pin down that the file is actually read, that it
 * is read before any module that consumes process.env, and that a real
 * environment variable always wins over the file.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEYS = [
    "CV_TEST_FROM_FILE",
    "CV_TEST_ALREADY_SET",
    "CV_TEST_BLANK",
    "CV_TEST_QUOTED",
    "CV_TEST_SIDE_EFFECT",
];

let dir: string;

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "cv-load-env-"));
    for (const key of KEYS) delete process.env[key];
    // Importing the module loads `.env` from the working directory. Pin that to
    // the empty temp dir so a developer's own .env never leaks into these tests.
    vi.spyOn(process, "cwd").mockReturnValue(dir);
    vi.resetModules();
});

afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    for (const key of KEYS) delete process.env[key];
});

describe("applyEnvFile", () => {
    it("copies variables from the file into process.env", async () => {
        const { applyEnvFile } = await import("../../src/lib/load-env.js");
        const file = join(dir, ".env");
        writeFileSync(file, "# comment\nCV_TEST_FROM_FILE=hello\nCV_TEST_QUOTED=\"two words\"\n");

        const applied = applyEnvFile(file);

        expect(process.env.CV_TEST_FROM_FILE).toBe("hello");
        expect(process.env.CV_TEST_QUOTED).toBe("two words");
        expect(applied).toEqual(["CV_TEST_FROM_FILE", "CV_TEST_QUOTED"]);
    });

    it("never overrides a variable that is already set in the environment", async () => {
        const { applyEnvFile } = await import("../../src/lib/load-env.js");
        const file = join(dir, ".env");
        writeFileSync(file, "CV_TEST_ALREADY_SET=from-file\n");
        process.env.CV_TEST_ALREADY_SET = "from-shell";

        const applied = applyEnvFile(file);

        expect(process.env.CV_TEST_ALREADY_SET).toBe("from-shell");
        expect(applied).toEqual([]);
    });

    it("leaves blank entries unset so code defaults still apply", async () => {
        const { applyEnvFile } = await import("../../src/lib/load-env.js");
        const file = join(dir, ".env");
        writeFileSync(file, "CV_TEST_BLANK=\nCV_TEST_FROM_FILE=set\n");

        applyEnvFile(file);

        expect("CV_TEST_BLANK" in process.env).toBe(false);
        expect(process.env.CV_TEST_FROM_FILE).toBe("set");
    });

    it("is a no-op when the file does not exist", async () => {
        const { applyEnvFile } = await import("../../src/lib/load-env.js");

        expect(applyEnvFile(join(dir, "missing.env"))).toEqual([]);
    });
});

describe("load-env module side effect", () => {
    it("loads .env from the working directory when imported", async () => {
        writeFileSync(join(dir, ".env"), "CV_TEST_SIDE_EFFECT=loaded\n");

        await import("../../src/lib/load-env.js");

        expect(process.env.CV_TEST_SIDE_EFFECT).toBe("loaded");
    });

    it("is the first import of the server entry point, ahead of every env consumer", () => {
        const entry = readFileSync(resolve(__dirname, "../../src/index.ts"), "utf-8");
        const firstImport = entry.match(/^import\s[^;]*;/m);

        expect(firstImport?.[0]).toBe('import "@/lib/load-env";');
    });

    it("the shipped .env.example parses and keeps PORT on the documented default", async () => {
        const { applyEnvFile } = await import("../../src/lib/load-env.js");
        const optional = ["REDIS_URL", "DATABASE_URL"];
        const saved = new Map(["PORT", ...optional].map((key) => [key, process.env[key]]));
        for (const key of saved.keys()) delete process.env[key];
        let applied: string[] = [];
        try {
            applied = applyEnvFile(resolve(__dirname, "../../.env.example"));
            expect(process.env.PORT).toBe("8080");
            expect(applied).toContain("PORT");
            // Redis and PostgreSQL are optional. A verbatim copy of the example
            // must not point the server at services a new user has not started,
            // or /health answers 503 on a working install.
            for (const key of optional) expect(applied).not.toContain(key);
        } finally {
            for (const key of applied) delete process.env[key];
            for (const [key, value] of saved) {
                if (value !== undefined) process.env[key] = value;
            }
        }
    });
});
