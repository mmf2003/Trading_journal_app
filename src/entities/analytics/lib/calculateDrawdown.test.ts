import { describe, expect, it } from "vitest";
import { createTrade } from "../../trade/lib/createTrade";
import type { CreateTradeInput } from "../../trade/model/types";
import { calculateDrawdown } from "./calculateDrawdown";
import { calculateEquityCurve } from "./calculateEquityCurve";
import type { EquityCurve } from "./calculateEquityCurve";

const scope = { accountId: "default-account", accountCurrency: "USD" };

// Construct a closed-equity series with its starting point.
function curve(...equity: number[]): EquityCurve {
    return {
        startingBalance: equity[0] ?? null,
        currentEquity: equity.at(-1) ?? null,
        cumulativePnl: equity.length ? equity[equity.length - 1] - equity[0] : 0,
        points: equity.map((value, index) => ({
            index,
            closedAt: null,
            symbol: null,
            netPnl: index === 0 ? 0 : value - equity[index - 1],
            cumulativePnl: value - equity[0],
            equity: value,
        })),
    };
}

describe("calculateDrawdown", () => {
    it("returns unavailable metrics for an empty account", () => {
        expect(calculateDrawdown(curve())).toEqual({
            peakEquity: null,
            currentDrawdown: null,
            currentDrawdownPercent: null,
            maxDrawdown: null,
            maxDrawdownPercent: null,
            recoveryFactor: null,
            points: [],
        });
    });

    it("has zero drawdown for uninterrupted equity growth", () => {
        expect(calculateDrawdown(curve(10000, 10100, 10300))).toMatchObject({
            peakEquity: 10300,
            currentDrawdown: 0,
            currentDrawdownPercent: 0,
            maxDrawdown: 0,
            maxDrawdownPercent: 0,
            recoveryFactor: null,
        });
    });

    it("uses the opening balance as the first high-water mark", () => {
        const result = calculateDrawdown(curve(10000, 9500, 9000));
        expect(result).toMatchObject({
            peakEquity: 10000,
            currentDrawdown: 1000,
            currentDrawdownPercent: 10,
            maxDrawdown: 1000,
            maxDrawdownPercent: 10,
            recoveryFactor: -1,
        });
    });

    it("preserves maximum drawdown after a complete recovery", () => {
        const result = calculateDrawdown(curve(10000, 10100, 10050, 10250));
        expect(result).toMatchObject({
            peakEquity: 10250,
            currentDrawdown: 0,
            maxDrawdown: 50,
            maxDrawdownPercent: 0.5,
            recoveryFactor: 5,
        });
        expect(result.points.map((point) => point.drawdownAmount)).toEqual([0, 0, 50, 0]);
    });

    it("tracks a current partial recovery without changing the historical maximum", () => {
        const result = calculateDrawdown(curve(1000, 1250, 1000, 1200));
        expect(result).toMatchObject({
            currentDrawdown: 50,
            currentDrawdownPercent: 4,
            maxDrawdown: 250,
            maxDrawdownPercent: 20,
            recoveryFactor: 0.8,
        });
    });

    it("tracks multiple high-water marks", () => {
        const result = calculateDrawdown(curve(1000, 1200, 900, 1300, 1100));
        expect(result.points.map((point) => point.peakEquity)).toEqual([
            1000, 1200, 1200, 1300, 1300,
        ]);
        expect(result.points.map((point) => point.drawdownAmount)).toEqual([0, 0, 300, 0, 200]);
        expect(result.maxDrawdown).toBe(300);
        expect(result.currentDrawdownPercent).toBe(15.38);
    });

    it("measures maximum currency amount and percentage independently", () => {
        const result = calculateDrawdown(curve(1000, 500, 10000, 9000));
        expect(result.maxDrawdown).toBe(1000);
        expect(result.maxDrawdownPercent).toBe(50);
    });

    it("does not divide by zero with a zero balance", () => {
        const result = calculateDrawdown(curve(0, -10, -5));
        expect(result.maxDrawdown).toBe(10);
        expect(result.maxDrawdownPercent).toBeNull();
        expect(result.currentDrawdownPercent).toBeNull();
        expect(result.recoveryFactor).toBe(-0.5);
    });

    it("starts calculating percentages after a positive peak is reached", () => {
        const result = calculateDrawdown(curve(0, -10, 50, 25));
        expect(result.points.map((point) => point.drawdownPercent)).toEqual([null, null, 0, 50]);
        expect(result.maxDrawdownPercent).toBe(50);
    });

    it("allows percentage drawdown above 100% for negative realized equity", () => {
        const result = calculateDrawdown(curve(100, -50));
        expect(result.maxDrawdownPercent).toBe(150);
        expect(result.maxDrawdown).toBe(150);
    });

    it("rounds monetary metrics without changing the underlying curve", () => {
        const input = curve(100, 100.1, 99.99);
        const original = structuredClone(input);
        expect(calculateDrawdown(input).maxDrawdown).toBe(0.11);
        expect(input).toEqual(original);
    });

    it("handles flat equity and a zero recovery-factor denominator", () => {
        expect(calculateDrawdown(curve(100, 100, 100))).toMatchObject({
            maxDrawdown: 0,
            maxDrawdownPercent: 0,
            recoveryFactor: null,
        });
    });

    it("uses realized net P&L, chronological closures and the selected account and currency", () => {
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
            commission: 5,
            swap: -2,
            accountBalance: 10000,
            conversionRate: 1,
            openedAt: "2026-12-01T08:00:00.000Z",
            closedAt: "2026-12-01T09:00:00.000Z",
        };
        const loss = createTrade({
            ...base,
            exitPrice: 950,
            openedAt: "2026-12-02T08:00:00.000Z",
            closedAt: "2026-12-02T09:00:00.000Z",
        });
        const result = calculateDrawdown(
            calculateEquityCurve(
                [loss, createTrade({ ...base, accountCurrency: "EUR" }), createTrade(base)],
                scope,
            ),
        );
        expect(result.peakEquity).toBe(10093);
        expect(result.maxDrawdown).toBe(57);
        expect(result.currentDrawdownPercent).toBe(0.56);
        expect(result.recoveryFactor).toBe(0.63);
    });
});
