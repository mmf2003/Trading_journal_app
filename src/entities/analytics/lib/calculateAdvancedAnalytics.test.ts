import { describe, expect, it } from "vitest";

import { createTrade } from "../../trade/lib/createTrade";
import type { CreateTradeInput, Trade } from "../../trade/model/types";
import {
    analyticsDimensions,
    calculateAdvancedAnalytics,
    sortAnalyticsGroups,
    type AnalyticsDimension,
} from "./calculateAdvancedAnalytics";
import { calculateTradeAnalytics } from "./calculateTradeAnalytics";

const scope = { accountId: "default-account", accountCurrency: "USD" };
const base: CreateTradeInput = {
    ...scope,
    symbol: "XAUUSD",
    direction: "long",
    entryPrice: 1000,
    exitPrice: 1000,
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

function trade(pnl: number, changes: Partial<CreateTradeInput> = {}): Trade {
    return createTrade({ ...base, exitPrice: base.entryPrice + pnl, ...changes });
}

function report(trades: Trade[], dimension: AnalyticsDimension = "strategy") {
    return calculateAdvancedAnalytics(trades, scope, dimension);
}

describe("Advanced analytics calculation", () => {
    it("returns no groups and unavailable compliance for an empty journal", () => {
        const data = report([]);
        expect(data.groups).toEqual([]);
        expect(data.overall.totalTrades).toBe(0);
        expect(data.discipline).toEqual({
            followed: 0,
            broken: 0,
            missing: 0,
            recorded: 0,
            rate: null,
        });
    });

    it("merges strategy spelling and whitespace variants", () => {
        const data = report([
            trade(100, { strategy: "Price   Action" }),
            trade(-50, { strategy: " price action " }),
        ]);
        expect(data.groups).toHaveLength(1);
        expect(data.groups[0].key).toBe("recorded:price action");
        expect(data.groups[0].metrics).toMatchObject({
            totalTrades: 2,
            netPnl: 50,
            winRate: 50,
            profitFactor: 2,
            expectancy: 25,
            averageRMultiple: 2.5,
        });
    });

    it("groups setups independently from strategies", () => {
        const data = report(
            [
                trade(20, { setup: "FVG", strategy: "A" }),
                trade(30, { setup: "fvg", strategy: "B" }),
            ],
            "setup",
        );
        expect(data.groups[0].metrics.netPnl).toBe(50);
        expect(data.groups).toHaveLength(1);
    });

    it("labels sessions and keeps unrecorded sessions separate", () => {
        const data = report(
            [
                trade(5, { session: "asian" }),
                trade(10, { session: "new-york" }),
                trade(20, { session: "london" }),
                trade(-5, { session: "other" }),
                trade(0),
            ],
            "session",
        );
        expect(data.groups.map((g) => g.label).sort()).toEqual([
            "Asian",
            "London",
            "New York",
            "Not recorded",
            "Other",
        ]);
    });

    it("labels each recorded emotion and the missing category", () => {
        const data = report(
            [
                trade(1, { emotion: "calm" }),
                trade(1, { emotion: "confident" }),
                trade(1, { emotion: "fear" }),
                trade(1, { emotion: "greed" }),
                trade(1, { emotion: "fomo" }),
                trade(1, { emotion: "revenge" }),
                trade(1, { emotion: "neutral" }),
                trade(1),
            ],
            "emotion",
        );
        expect(data.groups.map((g) => g.label).sort()).toEqual([
            "Calm",
            "Confident",
            "FOMO",
            "Fear",
            "Greed",
            "Neutral",
            "Not recorded",
            "Revenge",
        ]);
    });

    it("excludes unrecorded plan status from the compliance denominator", () => {
        const data = report(
            [
                trade(10, { followedPlan: true }),
                trade(10, { followedPlan: true }),
                trade(-20, { followedPlan: false }),
                trade(100),
            ],
            "followedPlan",
        );
        expect(data.discipline).toEqual({
            followed: 2,
            broken: 1,
            missing: 1,
            recorded: 3,
            rate: 66.67,
        });
        expect(data.groups.map((g) => g.label).sort()).toEqual([
            "Broke plan",
            "Followed plan",
            "Not recorded",
        ]);
    });

    it("distinguishes zero compliance from missing compliance", () => {
        expect(report([trade(10, { followedPlan: false })]).discipline.rate).toBe(0);
        expect(report([trade(10)]).discipline.rate).toBeNull();
    });

    it("keeps empty strings separate from a user's literal Not recorded label", () => {
        const data = report([trade(1, { strategy: " " }), trade(3, { strategy: "Not recorded" })]);
        expect(data.groups.map((g) => g.key).sort()).toEqual(["missing", "recorded:not recorded"]);
        expect(data.groups.map((g) => g.label).sort()).toEqual([
            "Not recorded",
            "Not recorded (entered)",
        ]);
    });

    it("isolates accounts and recorded currencies", () => {
        const data = report([
            trade(10),
            trade(20, { accountCurrency: "EUR" }),
            trade(30, { accountId: "prop" }),
        ]);
        expect(data.overall.netPnl).toBe(10);
        expect(data.discipline.missing).toBe(1);
    });

    it("filters inclusive local closing dates, including midnight and late evening", () => {
        const make = (date: Date) =>
            trade(10, {
                openedAt: new Date(date.getTime() - 3600000).toISOString(),
                closedAt: date.toISOString(),
            });
        const records = [
            make(new Date(2026, 11, 1, 23, 59)),
            make(new Date(2026, 11, 2, 0, 0)),
            make(new Date(2026, 11, 2, 23, 59)),
            make(new Date(2026, 11, 3, 0, 0)),
        ];
        expect(
            calculateAdvancedAnalytics(records, scope, "strategy", {
                from: "2026-12-02",
                to: "2026-12-02",
            }).overall.totalTrades,
        ).toBe(2);
        expect(
            calculateAdvancedAnalytics(records, scope, "strategy", { from: "2026-12-02", to: "" })
                .overall.totalTrades,
        ).toBe(3);
        expect(
            calculateAdvancedAnalytics(records, scope, "strategy", { from: "", to: "2026-12-02" })
                .overall.totalTrades,
        ).toBe(3);
    });

    it("marks a reversed date range invalid", () => {
        const data = calculateAdvancedAnalytics([trade(1)], scope, "strategy", {
            from: "2026-12-03",
            to: "2026-12-01",
        });
        expect(data.invalidRange).toBe(true);
        expect(data.groups).toEqual([]);
    });

    it("counts net outcomes after costs and includes breakeven in win rate", () => {
        const data = report([
            trade(20, { commission: 5, swap: -5 }),
            trade(4, { commission: 4 }),
            trade(2, { commission: 5 }),
        ]);
        expect(data.groups[0].metrics).toMatchObject({
            totalTrades: 3,
            winningTrades: 1,
            losingTrades: 1,
            breakevenTrades: 1,
            netPnl: 7,
            winRate: 33.33,
        });
    });

    it("uses existing analytics definitions for profit-factor and risk availability", () => {
        const data = report([
            trade(20, { strategy: "Win" }),
            trade(0, { strategy: "Flat" }),
            { ...trade(-10, { strategy: "Loss" }), rMultiple: null },
        ]);
        const groups = Object.fromEntries(data.groups.map((g) => [g.label, g.metrics]));
        expect(groups.Win.profitFactorStatus).toBe("unbounded");
        expect(groups.Flat.profitFactorStatus).toBe("unavailable");
        expect(groups.Loss.profitFactor).toBe(0);
        expect(groups.Loss.averageRMultiple).toBeNull();
    });

    it("reconciles totals and counts across every dimension", () => {
        const records = [
            trade(100, { strategy: "A", session: "asian", followedPlan: true }),
            trade(-50, { strategy: "B", setup: "FVG", emotion: "fear", followedPlan: false }),
            trade(0),
        ];
        const overall = calculateTradeAnalytics(records, scope);
        for (const { key } of analyticsDimensions) {
            const data = report(records, key);
            expect(data.overall).toEqual(overall);
            expect(data.groups.reduce((sum, g) => sum + g.metrics.totalTrades, 0)).toBe(
                overall.totalTrades,
            );
            expect(data.groups.reduce((sum, g) => sum + g.metrics.netPnl, 0)).toBe(overall.netPnl);
        }
    });

    it("sorts by P&L, count and win rate, with consistent ties", () => {
        const { groups } = report([
            trade(20, { strategy: "B" }),
            trade(20, { strategy: "A" }),
            trade(-10, { strategy: "A" }),
            trade(-10, { strategy: "C" }),
            trade(20, { strategy: "D" }),
        ]);
        const names = (sort: Parameters<typeof sortAnalyticsGroups>[1]) =>
            sortAnalyticsGroups(groups, sort).map((g) => g.label);
        expect(names("pnl-desc")).toEqual(["B", "D", "A", "C"]);
        expect(names("pnl-asc")).toEqual(["C", "A", "B", "D"]);
        expect(names("count")[0]).toBe("A");
        expect(names("win-rate")).toEqual(["B", "D", "A", "C"]);
    });

    it("does not mutate the records or the group collection when sorting", () => {
        const records = [trade(2), trade(3, { strategy: "Alpha" })];
        const snapshot = structuredClone(records);
        const data = report(records);
        const groups = structuredClone(data.groups);
        sortAnalyticsGroups(Object.freeze(data.groups), "count");
        expect(records).toEqual(snapshot);
        expect(data.groups).toEqual(groups);
    });
});
