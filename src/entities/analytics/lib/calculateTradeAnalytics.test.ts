import { describe, expect, it } from "vitest";

import { createTrade } from "../../trade/lib/createTrade";
import type { CreateTradeInput, Trade } from "../../trade/model/types";
import {
    calculateTradeAnalytics,
    getAnalyticsScopes,
    getScopedTrades,
} from "./calculateTradeAnalytics";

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
    openedAt: "2026-12-01T08:00:00.000Z",
    closedAt: "2026-12-01T09:00:00.000Z",
};

function trade(id: string, pnl: number, day = 1, changes: Partial<Trade> = {}): Trade {
    const date = `2026-12-${String(day).padStart(2, "0")}`;
    return {
        ...createTrade({
            ...base,
            exitPrice: base.entryPrice + pnl,
            openedAt: `${date}T08:00:00.000Z`,
            closedAt: `${date}T09:00:00.000Z`,
        }),
        id,
        ...changes,
    };
}

const analytics = (...trades: Trade[]) => calculateTradeAnalytics(trades, scope);

describe("Trade analytics engine", () => {
    it("returns safe empty metrics", () => {
        expect(analytics()).toEqual({
            scope,
            totalTrades: 0,
            winningTrades: 0,
            losingTrades: 0,
            breakevenTrades: 0,
            winRate: null,
            grossTradingPnl: 0,
            totalCommission: 0,
            totalSwap: 0,
            netPnl: 0,
            totalWinningPnl: 0,
            totalLosingPnl: 0,
            profitFactor: null,
            profitFactorStatus: "unavailable",
            averageWin: null,
            averageLoss: null,
            largestWin: null,
            largestLoss: null,
            expectancy: null,
            averageRMultiple: null,
            rMultipleCount: 0,
            averageRiskReward: null,
            riskRewardCount: 0,
            averageDurationMinutes: null,
            maxWinStreak: 0,
            maxLossStreak: 0,
            currentStreak: { result: null, count: 0 },
        });
    });

    it("calculates counts and net totals for mixed results", () => {
        const result = analytics(
            trade("a", 150),
            trade("b", -50),
            trade("c", 100),
            trade("d", -100),
            trade("e", 0),
        );
        expect(result).toMatchObject({
            totalTrades: 5,
            winningTrades: 2,
            losingTrades: 2,
            breakevenTrades: 1,
            totalWinningPnl: 250,
            totalLosingPnl: 150,
            netPnl: 100,
            winRate: 40,
            profitFactor: 1.67,
            profitFactorStatus: "finite",
            averageWin: 125,
            averageLoss: 75,
            largestWin: 150,
            largestLoss: 100,
            expectancy: 20,
        });
    });

    it("includes breakeven trades in the win rate and expectancy denominators", () => {
        expect(analytics(trade("a", 100), trade("b", 0))).toMatchObject({
            winRate: 50,
            expectancy: 50,
            averageWin: 100,
        });
    });

    it("handles a profitable journal with no losing trades without Infinity", () => {
        expect(analytics(trade("a", 80), trade("b", 120))).toMatchObject({
            winRate: 100,
            profitFactor: null,
            profitFactorStatus: "unbounded",
            averageLoss: null,
            largestLoss: null,
            netPnl: 200,
        });
    });

    it("handles a journal with only losses", () => {
        expect(analytics(trade("a", -40), trade("b", -80))).toMatchObject({
            winRate: 0,
            profitFactor: 0,
            profitFactorStatus: "finite",
            averageWin: null,
            largestWin: null,
            averageLoss: 60,
            netPnl: -120,
            expectancy: -60,
        });
    });

    it("handles only breakeven trades", () => {
        expect(analytics(trade("a", 0), trade("b", 0))).toMatchObject({
            breakevenTrades: 2,
            winRate: 0,
            netPnl: 0,
            profitFactor: null,
            profitFactorStatus: "unavailable",
            expectancy: 0,
            averageWin: null,
            averageLoss: null,
        });
    });

    it("classifies trades after commission and swap and does not subtract fees twice", () => {
        const win = createTrade({ ...base, exitPrice: 1020, commission: 2, swap: 1 });
        const loss = createTrade({ ...base, exitPrice: 1005, commission: 6, swap: -1 });
        const zero = createTrade({ ...base, exitPrice: 1004, commission: 3, swap: -1 });
        expect(analytics(win, loss, zero)).toMatchObject({
            grossTradingPnl: 29,
            totalCommission: 11,
            totalSwap: -1,
            netPnl: 17,
            totalWinningPnl: 19,
            totalLosingPnl: 2,
            winningTrades: 1,
            losingTrades: 1,
            breakevenTrades: 1,
            profitFactor: 9.5,
        });
    });

    it("uses recorded net P&L even if a supplied result label disagrees", () => {
        expect(analytics(trade("a", -25, 1, { result: "win" }))).toMatchObject({
            winningTrades: 0,
            losingTrades: 1,
            netPnl: -25,
        });
    });

    it("rounds monetary aggregates and does not expose floating point artifacts", () => {
        expect(analytics(trade("a", 0.1), trade("b", 0.2), trade("c", -0.1))).toMatchObject({
            netPnl: 0.2,
            totalWinningPnl: 0.3,
            totalLosingPnl: 0.1,
            profitFactor: 3,
            expectancy: 0.07,
        });
    });

    it("calculates average R-multiple and keeps valid zero values", () => {
        expect(
            analytics(
                trade("a", 20),
                trade("b", -10),
                trade("c", 0),
                trade("d", 40, 1, { rMultiple: null }),
            ),
        ).toMatchObject({ averageRMultiple: 0.33, rMultipleCount: 3 });
    });

    it("calculates average planned risk/reward only from available values", () => {
        expect(
            analytics(
                trade("a", 20, 1, { riskReward: 2 }),
                trade("b", -10, 1, { riskReward: 3 }),
                trade("c", 0, 1, { riskReward: null }),
            ),
        ).toMatchObject({ averageRiskReward: 2.5, riskRewardCount: 2 });
    });

    it("returns null averages when all R values are missing", () => {
        expect(analytics(trade("a", 10, 1, { rMultiple: null, riskReward: null }))).toMatchObject({
            averageRMultiple: null,
            rMultipleCount: 0,
            averageRiskReward: null,
            riskRewardCount: 0,
        });
    });

    it("calculates average trade duration", () => {
        const short = createTrade({ ...base, closedAt: "2026-12-01T08:30:00.000Z" });
        expect(analytics(short, trade("b", 10))).toMatchObject({ averageDurationMinutes: 45 });
    });

    it("calculates streaks in chronological closing order regardless of input order", () => {
        const first = trade("a", 50, 1);
        const second = trade("b", 30, 2);
        const third = trade("c", 20, 3);
        const fourth = trade("d", -10, 4);
        const fifth = trade("e", -20, 5);
        expect(analytics(fifth, third, first, fourth, second)).toMatchObject({
            maxWinStreak: 3,
            maxLossStreak: 2,
            currentStreak: { result: "loss", count: 2 },
        });
    });

    it("breaks winning and losing streaks on a breakeven", () => {
        expect(
            analytics(
                trade("a", 20, 1),
                trade("b", 0, 2),
                trade("c", 20, 3),
                trade("d", -10, 4),
                trade("e", 0, 5),
                trade("f", -10, 6),
            ),
        ).toMatchObject({
            maxWinStreak: 1,
            maxLossStreak: 1,
            currentStreak: { result: "loss", count: 1 },
        });
    });

    it("resets the current streak after a final breakeven", () => {
        expect(analytics(trade("a", 20, 1), trade("b", 0, 2))).toMatchObject({
            maxWinStreak: 1,
            currentStreak: { result: null, count: 0 },
        });
    });

    it("tracks the latest winning streak", () => {
        expect(analytics(trade("a", -10, 1), trade("b", 20, 2), trade("c", 30, 3))).toMatchObject({
            maxLossStreak: 1,
            maxWinStreak: 2,
            currentStreak: { result: "win", count: 2 },
        });
    });

    it("orders equal closing timestamps by opening time and then by ID", () => {
        const a = trade("a", 20);
        const b = trade("b", -10);
        const c = trade("c", 20, 1, { openedAt: "2026-12-01T07:00:00.000Z" });
        expect(getScopedTrades([b, a, c], scope).map(({ id }) => id)).toEqual(["c", "a", "b"]);
        expect(analytics(b, a, c)).toMatchObject({
            maxWinStreak: 2,
            currentStreak: { result: "loss", count: 1 },
        });
    });

    it("isolates different accounts with the same currency", () => {
        expect(analytics(trade("a", 20), trade("b", 500, 1, { accountId: "other" }))).toMatchObject(
            {
                totalTrades: 1,
                netPnl: 20,
            },
        );
    });

    it("isolates different currencies within the same account", () => {
        expect(
            analytics(trade("a", 20), trade("b", 500, 1, { accountCurrency: "EUR" })),
        ).toMatchObject({
            totalTrades: 1,
            netPnl: 20,
        });
    });

    it("returns empty metrics for an unknown account/currency pair", () => {
        expect(
            calculateTradeAnalytics([trade("a", 20)], { ...scope, accountCurrency: "EUR" }),
        ).toMatchObject({
            scope: { ...scope, accountCurrency: "EUR" },
            totalTrades: 0,
            netPnl: 0,
            winRate: null,
        });
    });

    it("does not mutate the source array or trade records", () => {
        const source = Object.freeze([
            Object.freeze(trade("b", -20, 2)),
            Object.freeze(trade("a", 50, 1)),
        ]);
        const snapshot = JSON.stringify(source);
        calculateTradeAnalytics(source, scope);
        expect(JSON.stringify(source)).toBe(snapshot);
    });
});

describe("Analytics account scopes", () => {
    it("returns no scopes when the journal is empty", () => {
        expect(getAnalyticsScopes([])).toEqual([]);
    });

    it("returns unique account/currency combinations in a stable order", () => {
        expect(
            getAnalyticsScopes([
                trade("a", 20),
                trade("b", 10),
                trade("c", 30, 1, { accountCurrency: "EUR" }),
                trade("d", 40, 1, { accountId: "account-2" }),
            ]),
        ).toEqual([
            { accountId: "account-2", accountCurrency: "USD" },
            { accountId: "default-account", accountCurrency: "EUR" },
            scope,
        ]);
    });

    it("does not collide when account identifiers contain separators", () => {
        const a = trade("a", 10, 1, { accountId: "a:b", accountCurrency: "c" });
        const b = trade("b", 10, 1, { accountId: "a", accountCurrency: "b:c" });
        expect(getAnalyticsScopes([a, b])).toHaveLength(2);
    });
});
