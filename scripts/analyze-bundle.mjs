import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const ENTRY = "index.html";
const DASHBOARD = "src/pages/dashboard/DashboardPage.tsx";
const CHARTS = "src/pages/dashboard/components/DashboardCharts.tsx";

export const ROUTES = {
    "/dashboard": DASHBOARD,
    "/trades": "src/pages/trades/TradesPage.tsx",
    "/trades/new": "src/pages/trade-create/TradeCreatePage.tsx",
    "/trades/:id": "src/pages/trade-details/TradeDetailsPage.tsx",
    "/trades/:id/edit": "src/pages/trade-edit/TradeEditPage.tsx",
    "/analytics": "src/pages/analytics/AnalyticsPage.tsx",
    "/calendar": "src/pages/calendar/CalendarPage.tsx",
    "/strategies": "src/pages/strategies/StrategiesPage.tsx",
    "/settings": "src/pages/settings/SettingsPage.tsx",
    "/login": "src/pages/login/LoginPage.tsx",
    "/register": "src/pages/register/RegisterPage.tsx",
};

export const CHUNK_BUDGET = 500000;
export const ENTRY_BUDGET = 500000;

// Traverse only static imports, not dynamicImports. A shared chunk or CSS file
// is counted once even if several modules refer to it.
export function collectStaticAssets(manifest, key) {
    const visited = new Set();
    const files = new Set();

    function visit(moduleKey) {
        if (visited.has(moduleKey)) return;
        const item = manifest[moduleKey];
        if (!item) throw new Error(`Manifest entry missing: ${moduleKey}`);
        visited.add(moduleKey);
        if (item.file) files.add(item.file);
        for (const css of item.css ?? []) files.add(css);
        for (const dependency of item.imports ?? []) visit(dependency);
    }

    visit(key);
    return files;
}

function difference(files, alreadyLoaded) {
    return new Set([...files].filter((file) => !alreadyLoaded.has(file)));
}

export function analyzeBundle(manifest, readAsset) {
    if (!manifest[ENTRY]?.isEntry) throw new Error("Build entry not found in manifest.");
    const initial = collectStaticAssets(manifest, ENTRY);
    const allJs = new Set(
        Object.values(manifest)
            .map((item) => item.file)
            .filter((file) => file?.endsWith(".js")),
    );
    const sizes = new Map();
    function size(file) {
        if (!sizes.has(file)) {
            const bytes = readAsset(file);
            sizes.set(file, { bytes: bytes.length, gzip: gzipSync(bytes).length });
        }
        return sizes.get(file);
    }

    function sum(files, extension) {
        let bytes = 0;
        let gzip = 0;
        let count = 0;
        for (const file of files) {
            if (!file.endsWith(extension)) continue;
            const item = size(file);
            bytes += item.bytes;
            gzip += item.gzip;
            count += 1;
        }
        return { bytes, gzip, count };
    }

    const errors = [];
    const entryJs = sum(initial, ".js");
    const entryCss = sum(initial, ".css");
    const entryFile = size(manifest[ENTRY].file);

    if (entryJs.bytes > ENTRY_BUDGET) {
        errors.push(`Initial static JS exceeds ${ENTRY_BUDGET / 1000} kB.`);
    }
    const chunks = [...allJs].map((file) => ({ file, ...size(file) }));
    chunks.sort((a, b) => b.bytes - a.bytes);
    for (const chunk of chunks) {
        if (chunk.bytes > CHUNK_BUDGET) errors.push(`Chunk exceeds budget: ${chunk.file}`);
    }

    const routes = [];
    for (const [route, key] of Object.entries(ROUTES)) {
        const item = manifest[key];
        if (!item?.isDynamicEntry || !manifest[ENTRY].dynamicImports?.includes(key)) {
            throw new Error(`Route is not a dynamic entry: ${route}`);
        }
        if (initial.has(item.file)) errors.push(`Route is eagerly loaded: ${route}`);
        const routeAssets = collectStaticAssets(manifest, key);
        if (manifest[CHARTS] && routeAssets.has(manifest[CHARTS].file)) {
            errors.push(`Chart chunk is eagerly loaded by route: ${route}`);
        }
        const extra = difference(routeAssets, initial);
        routes.push({ route, js: sum(extra, ".js"), css: sum(extra, ".css") });
    }

    const chartEntry = manifest[CHARTS];
    if (!chartEntry?.isDynamicEntry || !manifest[DASHBOARD].dynamicImports?.includes(CHARTS)) {
        throw new Error("Dashboard charts must be a separate dynamic entry.");
    }
    if (initial.has(chartEntry.file)) errors.push("Dashboard charts are in the initial entry.");
    const dashboardAssets = collectStaticAssets(manifest, DASHBOARD);
    const chartsExtra = difference(collectStaticAssets(manifest, CHARTS), dashboardAssets);

    return {
        entryFile,
        entryJs,
        entryCss,
        routes,
        chartJs: sum(chartsExtra, ".js"),
        chartCss: sum(chartsExtra, ".css"),
        largestChunk: chunks[0],
        totalJs: sum(allJs, ".js"),
        errors,
    };
}

const formatKb = (bytes) => `${(bytes / 1000).toFixed(2)} kB`;
function formatSize(value) {
    return `${formatKb(value.bytes)} (gzip ${formatKb(value.gzip)})`;
}

function main() {
    const dist = resolve("dist");
    const manifest = JSON.parse(readFileSync(resolve(dist, ".vite/manifest.json"), "utf8"));
    const report = analyzeBundle(manifest, (file) => readFileSync(resolve(dist, file)));

    console.log("Trading Journal — production bundle audit");
    console.log(`Entry file:          ${formatSize(report.entryFile)}`);
    console.log(`Initial static JS:   ${formatSize(report.entryJs)}`);
    console.log(`Initial static CSS:  ${formatSize(report.entryCss)}`);
    console.log(
        `Largest JS chunk:    ${formatSize(report.largestChunk)} (${report.largestChunk.file})`,
    );
    console.log(
        `All JS chunks:       ${formatSize(report.totalJs)} across ${report.totalJs.count} files`,
    );
    console.log("\nAdditional assets per route (excluding initial static files):");
    for (const row of report.routes) {
        console.log(
            `${row.route.padEnd(22)} JS ${formatSize(row.js)} | CSS ${formatSize(row.css)}`,
        );
    }
    console.log(
        `\nCharts after dashboard: JS ${formatSize(report.chartJs)} | CSS ${formatSize(report.chartCss)}`,
    );

    if (report.errors.length > 0) {
        for (const error of report.errors) console.error(error);
        process.exitCode = 1;
    } else {
        console.log("\nPASS: 11 lazy routes, separate chart entry, all JS budget checks passed.");
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    try {
        main();
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        console.error("Run npm run build before npm run analyze:bundle.");
        process.exitCode = 1;
    }
}
