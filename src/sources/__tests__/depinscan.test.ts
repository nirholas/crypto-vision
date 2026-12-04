/**
 * Tests for src/sources/depinscan.ts
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/fetcher.js", () => ({ fetchJSON: vi.fn() }));
vi.mock("../../lib/cache.js", () => ({
    cache: { wrap: vi.fn((_k: string, _t: number, fn: () => unknown) => fn()) },
}));

import { fetchJSON } from "../../lib/fetcher.js";
import { getProjects, getProject, getCategories, getMetrics } from "../depinscan.js";

const mockFetch = fetchJSON as ReturnType<typeof vi.fn>;

const projects = [
    { name: "Helium", slug: "helium", category: "Wireless", marketCap: 500, activeDevices: 1000, monthlyRevenue: 10 },
    { name: "Hivemapper", slug: "hivemapper", category: "Sensors", marketCap: 300, activeDevices: 4000, monthlyRevenue: 30 },
    { name: "Render", slug: "render", category: "Compute", marketCap: 900, activeDevices: 200, monthlyRevenue: 20 },
    { name: "Althea", slug: "althea", category: "Wireless", marketCap: 100, activeDevices: 50 },
];

describe("depinscan source adapter", () => {
    beforeEach(() => { mockFetch.mockReset(); });

    describe("getProjects", () => {
        it("returns DePIN projects", async () => {
            mockFetch.mockResolvedValue(projects);
            const result = await getProjects(10);
            expect(result).toEqual(projects);
            expect(mockFetch).toHaveBeenCalledWith("https://api.depinscan.io/api/projects?limit=10");
        });

        it("handles error", async () => {
            mockFetch.mockRejectedValue(new Error("fail"));
            await expect(getProjects(10)).rejects.toThrow();
        });
    });

    describe("getProject", () => {
        it("returns project detail", async () => {
            mockFetch.mockResolvedValue({ name: "Helium", description: "IoT network" });
            const result = await getProject("helium");
            expect(result).toEqual({ name: "Helium", description: "IoT network" });
            expect(mockFetch).toHaveBeenCalledWith("https://api.depinscan.io/api/projects/helium");
        });

        it("returns null when the project lookup fails", async () => {
            mockFetch.mockRejectedValue(new Error("404"));
            expect(await getProject("missing")).toBeNull();
        });
    });

    describe("getCategories", () => {
        it("returns categories", async () => {
            mockFetch.mockResolvedValue(projects);
            const result = await getCategories();
            expect(result).toEqual(["Compute", "Sensors", "Wireless"]);
        });
    });

    describe("getMetrics", () => {
        it("returns DePIN metrics", async () => {
            mockFetch.mockResolvedValue(projects);
            const result = await getMetrics();
            expect(result.totalProjects).toBe(4);
            expect(result.totalMarketCap).toBe(1800);
            expect(result.totalActiveDevices).toBe(5250);
            expect(result.totalMonthlyRevenue).toBe(60);
            expect(result.categories).toEqual({ Wireless: 2, Sensors: 1, Compute: 1 });
            expect(result.topByMarketCap.map((p) => p.slug)).toEqual(["render", "helium", "hivemapper", "althea"]);
            expect(result.topByDevices[0].slug).toBe("hivemapper");
            expect(result.topByRevenue[0].slug).toBe("hivemapper");
        });
    });
});
