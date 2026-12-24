import { describe, expect, it } from "vitest";

import { calculateTradeAnalytics } from "../../../entities/analytics/lib/calculateTradeAnalytics";
import { createTrade } from "../../../entities/trade/lib/createTrade";
import type { CreateTradeInput, Trade } from "../../../entities/trade/model/types";
import { buildDashboardMetrics } from "./buildDashboardMetrics";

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

function makeTrade(pnl: number, changes: Partial<CreateTradeInput> = {}) {
    return createTrade({ ...base, exitPrice: base.entryPrice + pnl, ...changes });
}

function metrics(trades: Trade[] = [], currency = "USD") {
    return buildDashboardMetrics(
        calculateTradeAnalytics(trades, { ...scope, accountCurrency: currency }),
    );
}

function metric(title: string, trades: Trade[] = [], currency = "USD") {
    return metrics(trades, currency).find((item) => item.title === title);
}

describe("Dashboard metric formatting", () => {
    it("returns nine distinct metrics with no demonstration data", () => {
        const result = metrics();
        expect(result).toHaveLength(9);
        expect(new Set(result.map(({ title }) => title)).size).toBe(9);
        expect(metric("Net P&L")?.value).toBe("0.00 USD");
        expect(metric("Total Trades")?.value).toBe("0");
        expect(result.filter(({ value }) => value === "—")).toHaveLength(7);
    });

    it("formats positive and negative monetary metrics with the correct currency and trend", () => {
        expect(metric("Net P&L", [makeTrade(1500)])).toMatchObject({
            value: "+1,500.00 USD",
            trend: "positive",
        });
        expect(metric("Net P&L", [makeTrade(-20)])).toMatchObject({
            value: "-20.00 USD",
            trend: "negative",
        });
        expect(metric("Expectancy", [makeTrade(150), makeTrade(-50)])).toMatchObject({
            value: "+50.00 USD",
            trend: "positive",
        });
    });

    it("supports USDT without relying on ISO currency codes", () => {
        expect(metric("Net P&L", [makeTrade(20, { accountCurrency: "USDT" })], "USDT")?.value).toBe(
            "+20.00 USDT",
        );
    });

    it("formats win rate and result counts", () => {
        const trades = [makeTrade(100), makeTrade(-20), makeTrade(0)];
        expect(metric("Win Rate", trades)).toMatchObject({
            value: "33.33%",
            description: "1 of 3 trades won",
        });
        expect(metric("Total Trades", trades)).toMatchObject({
            value: "3",
            description: "1 win · 1 loss · 1 breakeven",
        });
    });

    it("distinguishes the three profit factor states", () => {
        expect(metric("Profit Factor", [makeTrade(100), makeTrade(-40)])?.value).toBe("2.50");
        expect(metric("Profit Factor", [makeTrade(100)])).toMatchObject({
            value: "∞",
            description: "No losing trades",
        });
        expect(metric("Profit Factor", [makeTrade(0)])).toMatchObject({
            value: "—",
            description: "No winning or losing trades",
        });
        expect(metric("Profit Factor", [makeTrade(-40)])?.value).toBe("0.00");
    });

    it("formats planned risk/reward separately from realized R-multiple", () => {
        const trades = [makeTrade(20), makeTrade(-10)];
        expect(metric("Average Risk/Reward", trades)?.value).toBe("1:2.00");
        expect(metric("Average R-Multiple", trades)?.value).toBe("+0.50 R");
    });

    it("preserves a valid zero R-multiple and win rate", () => {
        const trades = [makeTrade(0)];
        expect(metric("Average R-Multiple", trades)).toMatchObject({
            value: "0.00 R",
            trend: "neutral",
        });
        expect(metric("Win Rate", trades)?.value).toBe("0.00%");
    });

    it("displays average loss as a negative amount even though the engine returns its magnitude", () => {
        const trades = [makeTrade(100), makeTrade(-30), makeTrade(-50)];
        expect(metric("Average Win", trades)).toMatchObject({
            value: "+100.00 USD",
            trend: "positive",
        });
        expect(metric("Average Loss", trades)).toMatchObject({
            value: "-40.00 USD",
            trend: "negative",
        });
        expect(metric("Average Loss", [makeTrade(100)])).toMatchObject({
            value: "—",
            trend: "neutral",
        });
    });
});
