import { describe, expect, it } from "vitest";

import { trade } from "../__tests__/fixtures";
import { CSV_COLUMNS, tradesToCsv } from "./tradesCsv";

describe("Trading history CSV export", () => {
    it("emits UTF-8 BOM, header, CRLF and one row per trade", () => {
        const csv = tradesToCsv([trade("trade-1"), trade("trade-2")]);
        const [header, first, second, end] = csv.split("\r\n");
        expect(header).toBe("\uFEFF" + CSV_COLUMNS.join(","));
        expect(first).toContain('"trade-1","default-account","USD","XAUUSD","long"');
        expect(second).toContain('"trade-2"');
        expect(end).toBe("");
        expect(first.split(",")).toHaveLength(CSV_COLUMNS.length);
    });

    it("quotes embedded commas, double quotes and line breaks", () => {
        expect(tradesToCsv([trade("trade-1", { notes: 'Good, "clean"\nentry' })])).toContain(
            '"Good, ""clean""\nentry"',
        );
    });

    it.each(["=1+1", "+cmd", "-cmd", "@SUM(A1)", "  =1+1", "\ttext", "\n=1"])(
        "neutralizes spreadsheet formulas in text: %j",
        (text) => {
            expect(tradesToCsv([trade("trade-1", { notes: text })])).toContain(`"'${text}"`);
        },
    );

    it("preserves negative numeric values, nulls and false flags", () => {
        const row = tradesToCsv([
            trade("trade-1", { netPnl: -10, riskPercent: null, followedPlan: false }),
        ])
            .split("\r\n")[1]
            .split(",");
        expect(row[CSV_COLUMNS.indexOf("net_pnl")]).toBe("-10");
        expect(row[CSV_COLUMNS.indexOf("risk_percent")]).toBe("");
        expect(row[CSV_COLUMNS.indexOf("followed_plan")]).toBe("false");
    });

    it("exports UTC dates, original account currency and image count, not image content", () => {
        const row = tradesToCsv([
            trade("trade-1", {
                accountCurrency: "EUR",
                openedAt: "2026-12-01T11:00:00+03:00",
                screenshots: ["idb:one"],
            }),
        ])
            .split("\r\n")[1]
            .split(",");
        expect(row[CSV_COLUMNS.indexOf("opened_at_utc")]).toBe('"2026-12-01T08:00:00.000Z"');
        expect(row[CSV_COLUMNS.indexOf("currency")]).toBe('"EUR"');
        expect(row[CSV_COLUMNS.indexOf("screenshot_count")]).toBe("1");
        expect(row.join(",")).not.toContain("idb:one");
    });

    it("exports only the header for an empty journal", () => {
        expect(tradesToCsv([])).toBe("\uFEFF" + CSV_COLUMNS.join(",") + "\r\n");
    });
});
