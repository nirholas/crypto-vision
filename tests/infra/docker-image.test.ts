/**
 * Tests for the container images: Dockerfile (API) and Dockerfile.worker.
 *
 * A container that builds but cannot start is invisible to `npm run build`
 * and to every unit test, so these tests check the two properties that decide
 * whether `docker build` followed by `docker run` works at all:
 *
 *  1. The final stage installs every package the compiled service imports.
 *  2. The build stage copies the tsconfig the `build` script compiles with.
 */

import { readdirSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "../..");
const DOCKERFILES = ["Dockerfile", "Dockerfile.worker"];

interface PackageJson {
    scripts: Record<string, string>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
}

const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf-8")) as PackageJson;

/** Split a Dockerfile into stages, each a list of logical instructions. */
function stages(dockerfile: string): string[][] {
    const text = readFileSync(join(ROOT, dockerfile), "utf-8").replace(/\\\r?\n/g, " ");
    const result: string[][] = [];
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        if (/^FROM\s/i.test(line)) result.push([]);
        result[result.length - 1]?.push(line);
    }
    return result;
}

/** True when the `npm ci` in a stage leaves devDependencies out of node_modules. */
function installOmitsDev(stage: string[]): boolean {
    let productionEnv = false;
    let omitsDev = false;
    for (const line of stage) {
        if (/^ENV\s+NODE_ENV[=\s]+production\b/i.test(line)) productionEnv = true;
        if (!/^RUN\s/i.test(line) || !/\bnpm\s+(ci|install)\b/.test(line)) continue;
        if (/--include[=\s]dev\b/.test(line)) omitsDev = false;
        else if (/--omit[=\s]dev\b|--production\b|--only[=\s]prod/.test(line)) omitsDev = true;
        else omitsDev = productionEnv;
    }
    return omitsDev;
}

function sourceFiles(dir: string): string[] {
    const files: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name !== "__tests__") files.push(...sourceFiles(full));
        } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
            files.push(full);
        }
    }
    return files;
}

/** Every third-party package the service source imports at runtime. */
function runtimePackages(): string[] {
    const builtins = new Set(builtinModules);
    const found = new Set<string>();
    const importRe = /(?:^|\n)\s*(?:import|export)\s+(?!type\s)(?:[^"'`;]*?\sfrom\s+)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;
    for (const file of sourceFiles(join(ROOT, "src"))) {
        const code = readFileSync(file, "utf-8");
        for (const match of code.matchAll(importRe)) {
            const spec = match[1] ?? match[2];
            if (spec.startsWith(".") || spec.startsWith("@/") || spec.startsWith("node:")) continue;
            const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
            if (!builtins.has(name)) found.add(name);
        }
    }
    return [...found].sort();
}

describe("container images", () => {
    it("finds the packages the service imports", () => {
        const packages = runtimePackages();

        expect(packages).toContain("hono");
        expect(packages).toContain("@hono/node-server");
        expect(packages).toContain("zod");
    });

    it.each(DOCKERFILES)("%s final stage installs every package the service imports", (dockerfile) => {
        const finalStage = stages(dockerfile).at(-1) ?? [];
        const installed = new Set([
            ...Object.keys(pkg.dependencies ?? {}),
            ...(installOmitsDev(finalStage) ? [] : Object.keys(pkg.devDependencies ?? {})),
        ]);

        const missing = runtimePackages().filter((name) => !installed.has(name));

        expect(missing).toEqual([]);
    });

    it.each(DOCKERFILES)("%s copies the tsconfig that the build script compiles with", (dockerfile) => {
        const project = pkg.scripts.build.match(/tsc\s+-p\s+(\S+)/)?.[1];
        expect(project).toBeDefined();

        const buildStage = stages(dockerfile).find((stage) =>
            stage.some((line) => /^RUN\s+npm\s+run\s+build\b/.test(line)),
        );
        expect(buildStage).toBeDefined();

        const copied = (buildStage ?? [])
            .filter((line) => /^COPY\s/i.test(line) && !/--from=/.test(line))
            .flatMap((line) => line.split(/\s+/).slice(1, -1));
        const covers = copied.some((pattern) => {
            const re = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
            return re.test(project as string);
        });

        expect(covers).toBe(true);
    });
});
