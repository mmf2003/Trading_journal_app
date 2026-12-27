import { describe, expect, it } from "vitest";
import { analyzeBundle, collectStaticAssets, ROUTES } from "./analyze-bundle.mjs";

const dashboard = ROUTES["/dashboard"];
const charts = "src/pages/dashboard/components/DashboardCharts.tsx";
function fixture() {
    const manifest = {
        "index.html": {
            file: "assets/index.js",
            isEntry: true,
            imports: ["shared"],
            dynamicImports: Object.values(ROUTES),
            css: ["assets/base.css"],
        },
        shared: {
            file: "assets/shared.js",
            imports: ["index.html"],
            css: ["assets/base.css"],
        },
    };
    for (const [index, key] of Object.values(ROUTES).entries()) {
        manifest[key] = {
            file: `assets/route-${index}.js`,
            isDynamicEntry: true,
            imports: ["shared", "index.html"],
        };
    }
    manifest[dashboard].dynamicImports = [charts];
    manifest[charts] = {
        file: "assets/charts.js",
        isDynamicEntry: true,
        imports: [dashboard],
        css: ["assets/charts.css"],
    };
    return manifest;
}
const bytes = () => Buffer.alloc(100);

describe("Production bundle manifest audit", () => {
    it("traverses cyclic static imports only and counts shared files once", () => {
        expect([...collectStaticAssets(fixture(), "index.html")]).toEqual([
            "assets/index.js",
            "assets/base.css",
            "assets/shared.js",
        ]);
    });

    it("reports separate route and chart sizes without counting initial assets twice", () => {
        const result = analyzeBundle(fixture(), bytes);
        expect(result.entryJs).toMatchObject({ bytes: 200, count: 2 });
        expect(result.entryCss.bytes).toBe(100);
        expect(result.routes).toHaveLength(11);
        expect(result.routes[0].js.bytes).toBe(100);
        expect(result.chartJs).toMatchObject({ bytes: 100, count: 1 });
        expect(result.chartCss.bytes).toBe(100);
        expect(result.errors).toEqual([]);
    });

    it("detects missing or non-dynamic routes", () => {
        const manifest = fixture();
        manifest[ROUTES["/trades"]].isDynamicEntry = false;
        expect(() => analyzeBundle(manifest, bytes)).toThrow("Route is not a dynamic entry");
    });

    it("rejects missing chart splitting", () => {
        const manifest = fixture();
        manifest[dashboard].dynamicImports = [];
        expect(() => analyzeBundle(manifest, bytes)).toThrow("separate dynamic entry");
    });

    it("detects an eagerly imported chart chunk", () => {
        const manifest = fixture();
        manifest[ROUTES["/settings"]].imports.push(charts);
        expect(analyzeBundle(manifest, bytes).errors).toContain(
            "Chart chunk is eagerly loaded by route: /settings",
        );
    });

    it("flags large individual chunks and an oversized aggregate initial payload", () => {
        const result = analyzeBundle(fixture(), (file) =>
            Buffer.alloc(file === "assets/index.js" ? 510000 : 100),
        );
        expect(result.errors).toContain("Initial static JS exceeds 500 kB.");
        expect(result.errors).toContain("Chunk exceeds budget: assets/index.js");
        const aggregateOnly = analyzeBundle(fixture(), (file) =>
            Buffer.alloc(file === "assets/index.js" || file === "assets/shared.js" ? 260000 : 100),
        );
        expect(aggregateOnly.errors).toEqual(["Initial static JS exceeds 500 kB."]);
    });
});
