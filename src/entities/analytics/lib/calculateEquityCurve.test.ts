import { describe, expect, it } from "vitest";
import { createTrade } from "../../trade/lib/createTrade";
import type { CreateTradeInput } from "../../trade/model/types";
import { calculateEquityCurve } from "./calculateEquityCurve";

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

function trade(pnl: number, day = 1, changes: Partial<CreateTradeInput> = {}) {
    const date = `2026-12-${String(day).padStart(2, "0")}`;
    return createTrade({
        ...base,
        exitPrice: base.entryPrice + pnl,
        openedAt: `${date}T08:00:00.000Z`,
        closedAt: `${date}T09:00:00.000Z`,
        ...changes,
    });
}

describe("calculateEquityCurve", () => {
    it("does not invent a balance for an empty account", () => {
        expect(calculateEquityCurve([], scope)).toEqual({
            startingBalance: null,
            currentEquity: null,
            cumulativePnl: 0,
            points: [],
        });
    });

    it("includes the starting point and every closed trade in order", () => {
        const result = calculateEquityCurve([trade(-50, 2), trade(200, 3), trade(100, 1)], scope);
        expect(result.startingBalance).toBe(10000);
        expect(result.currentEquity).toBe(10250);
        expect(result.cumulativePnl).toBe(250);
        expect(result.points.map((point) => point.equity)).toEqual([10000, 10100, 10050, 10250]);
        expect(result.points.map((point) => point.index)).toEqual([0, 1, 2, 3]);
    });

    it("includes commission and swap through net P&L", () => {
        const result = calculateEquityCurve([trade(100, 1, { commission: 5, swap: -2 })], scope);
        expect(result.cumulativePnl).toBe(93);
        expect(result.points[1].netPnl).toBe(93);
        expect(result.currentEquity).toBe(10093);
    });

    it("isolates account IDs and currencies", () => {
        const result = calculateEquityCurve(
            [
                trade(50),
                trade(200, 1, { accountCurrency: "EUR" }),
                trade(300, 1, { accountId: "other" }),
            ],
            scope,
        );
        expect(result.cumulativePnl).toBe(50);
        expect(result.points).toHaveLength(2);
    });

    it("uses the earliest opening balance even for overlapping trades", () => {
        const result = calculateEquityCurve(
            [
                trade(50, 2, { accountBalance: 20000 }),
                trade(100, 1, { accountBalance: 5000, closedAt: "2026-12-03T09:00:00.000Z" }),
            ],
            scope,
        );
        expect(result.startingBalance).toBe(5000);
        expect(result.points.map((point) => point.equity)).toEqual([5000, 5050, 5150]);
    });

    it("does not reset equity from later balance snapshots", () => {
        const result = calculateEquityCurve(
            [trade(50), trade(-10, 2, { accountBalance: 42 })],
            scope,
        );
        expect(result.currentEquity).toBe(10040);
    });

    it("handles breakeven and negative equity", () => {
        const result = calculateEquityCurve(
            [trade(0, 1, { accountBalance: 10 }), trade(-25, 2)],
            scope,
        );
        expect(result.points.map((point) => point.equity)).toEqual([10, 10, -15]);
    });

    it("rounds monetary accumulation to cents and preserves zero balance", () => {
        const result = calculateEquityCurve(
            [trade(0.1, 1, { accountBalance: 0 }), trade(0.2, 2)],
            scope,
        );
        expect(result.startingBalance).toBe(0);
        expect(result.cumulativePnl).toBe(0.3);
        expect(result.currentEquity).toBe(0.3);
    });

    it("does not mutate the trades", () => {
        const trades = [trade(50, 2), trade(-10, 1)];
        const copy = structuredClone(trades);
        calculateEquityCurve(Object.freeze(trades), scope);
        expect(trades).toEqual(copy);
    });

    it("orders simultaneous closures deterministically by open date and ID", () => {
        const a = { ...trade(10), id: "a" };
        const b = { ...trade(-5), id: "b" };
        expect(calculateEquityCurve([b, a], scope).points.map((point) => point.netPnl)).toEqual([
            0, 10, -5,
        ]);
    });
});
