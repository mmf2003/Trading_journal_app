import { describe, expect, it } from "vitest";
import { createTrade } from "../../trade/lib/createTrade";
import type { CreateTradeInput, Trade } from "../../trade/model/types";
import { calculatePerformanceCharts } from "./calculatePerformanceCharts";
import { calculateTradeAnalytics } from "./calculateTradeAnalytics";

const scope = { accountId: "default-account", accountCurrency: "USD" };

const base: CreateTradeInput = {
    ...scope,
    symbol: "XAUUSD",
    direction: "long",
    entryPrice: 1000,
    exitPrice: 1100,
    positionSize: 1,
    contractSize: 1,
    stopLoss: 990,
    takeProfit: 1020,
    commission: 0,
    swap: 0,
    accountBalance: 10000,
    conversionRate: 1,
    openedAt: new Date(2026, 11, 1, 8).toISOString(),
    closedAt: new Date(2026, 11, 1, 9).toISOString(),
};

function trade(
    pnl: number,
    date = new Date(2026, 11, 1, 9),
    changes: Partial<CreateTradeInput> = {},
): Trade {
    const direction = changes.direction ?? "long";
    return createTrade({
        ...base,
        direction,
        exitPrice: 1000 + (direction === "long" ? pnl : -pnl),
        stopLoss: direction === "long" ? 990 : 1010,
        takeProfit: direction === "long" ? 1020 : 980,
        openedAt: new Date(date.getTime() - 60 * 60 * 1000).toISOString(),
        closedAt: date.toISOString(),
        ...changes,
    });
}

const calculate = (trades: readonly Trade[]) => calculatePerformanceCharts(trades, scope);

describe("calculatePerformanceCharts", () => {
    it("returns empty aggregates and unavailable win rates for no trades", () => {
        const data = calculate([]);
        expect(data.totalTrades).toBe(0);
        expect(data.daily).toEqual([]);
        expect(data.monthly).toEqual([]);
        expect(data.symbols).toEqual([]);
        expect(data.directions.map((row) => [row.key, row.count, row.winRate])).toEqual([
            ["long", 0, null],
            ["short", 0, null],
        ]);
        expect(data.distribution.map((row) => [row.key, row.count, row.percent])).toEqual([
            ["win", 0, null],
            ["loss", 0, null],
            ["breakeven", 0, null],
        ]);
    });

    it("groups trades closing on the same local day and sorts days chronologically", () => {
        const data = calculate([
            trade(200, new Date(2026, 11, 3, 9)),
            trade(100),
            trade(-50, new Date(2026, 11, 1, 22)),
        ]);
        expect(data.daily.map((row) => [row.key, row.netPnl, row.count])).toEqual([
            ["2026-12-01", 50, 2],
            ["2026-12-03", 200, 1],
        ]);
    });

    it("groups months across year boundaries using local calendar dates", () => {
        const data = calculate([
            trade(200, new Date(2027, 0, 1, 0, 5)),
            trade(-50, new Date(2026, 11, 31, 23, 55)),
            trade(100),
        ]);
        expect(data.monthly.map((row) => [row.key, row.netPnl])).toEqual([
            ["2026-12", 50],
            ["2027-01", 200],
        ]);
    });

    it("uses the closing date, not the opening date, for daily results", () => {
        const data = calculate([trade(50, new Date(2026, 11, 2, 0, 15))]);
        expect(data.daily[0].key).toBe("2026-12-02");
    });

    it("omits days and months without closed trades", () => {
        const data = calculate([trade(25), trade(25, new Date(2027, 2, 15, 18))]);
        expect(data.daily).toHaveLength(2);
        expect(data.monthly.map((row) => row.key)).toEqual(["2026-12", "2027-03"]);
    });

    it("classifies outcomes using net P&L including commission and swap", () => {
        const data = calculate([
            trade(100, undefined, { commission: 5, swap: -2 }),
            trade(10, undefined, { commission: 10 }),
            trade(5, undefined, { commission: 8 }),
        ]);
        expect(data.daily[0]).toMatchObject({
            netPnl: 90,
            count: 3,
            wins: 1,
            losses: 1,
            breakeven: 1,
            winRate: 33.33,
        });
        expect(data.distribution.map((row) => [row.count, row.percent])).toEqual([
            [1, 33.33],
            [1, 33.33],
            [1, 33.33],
        ]);
    });

    it("handles all breakeven outcomes", () => {
        const data = calculate([trade(0), trade(0)]);
        expect(data.distribution.map((row) => row.percent)).toEqual([0, 0, 100]);
        expect(data.daily[0].netPnl).toBe(0);
        expect(data.daily[0].winRate).toBe(0);
    });

    it("keeps direction totals and rates separate", () => {
        const data = calculate([
            trade(100),
            trade(-50),
            trade(200, undefined, { direction: "short" }),
            trade(0, undefined, { direction: "short" }),
        ]);
        expect(data.directions).toMatchObject([
            { key: "long", count: 2, netPnl: 50, wins: 1, losses: 1, winRate: 50 },
            { key: "short", count: 2, netPnl: 200, wins: 1, breakeven: 1, winRate: 50 },
        ]);
    });

    it("keeps untraded directions unavailable, not false win rates", () => {
        const data = calculate([trade(100)]);
        expect(data.directions[1]).toMatchObject({
            key: "short",
            count: 0,
            netPnl: 0,
            winRate: null,
        });
    });

    it("groups symbols and ranks by total net P&L with deterministic ties", () => {
        const data = calculate([
            trade(100, undefined, { symbol: " xauusd " }),
            trade(-50, undefined, { symbol: "XAUUSD" }),
            trade(50, undefined, { symbol: "EURUSD" }),
            trade(-10, undefined, { symbol: "BTCUSD" }),
        ]);
        expect(data.symbols.map((row) => [row.label, row.netPnl, row.count])).toEqual([
            ["EURUSD", 50, 1],
            ["XAUUSD", 50, 2],
            ["BTCUSD", -10, 1],
        ]);
    });

    it("isolates account IDs and currencies", () => {
        const data = calculate([
            trade(10),
            trade(50, undefined, { accountCurrency: "EUR" }),
            trade(100, undefined, { accountId: "other" }),
        ]);
        expect(data.totalTrades).toBe(1);
        expect(data.monthly[0].netPnl).toBe(10);
        expect(data.distribution[0].percent).toBe(100);
    });

    it("rounds accumulated P&L to cents", () => {
        const data = calculate([trade(0.1), trade(0.2), trade(-0.3)]);
        expect(data.monthly[0].netPnl).toBe(0);
        expect(data.symbols[0].netPnl).toBe(0);
        expect(data.directions[0].netPnl).toBe(0);
    });

    it("reconciles every grouping to the core analytics engine", () => {
        const trades = [
            trade(100, undefined, { commission: 1 }),
            trade(-50, new Date(2026, 11, 2, 9), { direction: "short", symbol: "EURUSD" }),
            trade(200, new Date(2027, 0, 2, 9)),
            trade(0, undefined, { symbol: "BTCUSD" }),
        ];
        const data = calculate(trades);
        const analytics = calculateTradeAnalytics(trades, scope);
        for (const rows of [data.daily, data.monthly, data.directions, data.symbols]) {
            expect(rows.reduce((sum, row) => sum + row.netPnl, 0)).toBe(analytics.netPnl);
            expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(analytics.totalTrades);
        }
        expect(data.distribution.map((row) => row.count)).toEqual([
            analytics.winningTrades,
            analytics.losingTrades,
            analytics.breakevenTrades,
        ]);
    });

    it("does not mutate input records or reorder the caller's array", () => {
        const trades = Object.freeze([trade(200, new Date(2027, 0, 1, 9)), trade(-50)]);
        const copy = structuredClone(trades);
        calculate(trades);
        expect(trades).toEqual(copy);
    });
});
