import { describe, expect, it } from "vitest";

import { calculateTradeMetrics } from "./calculateTradeMetrics";

import type { TradeMetricsInput } from "./calculateTradeMetrics";

const baseTrade: TradeMetricsInput = {
    direction: "long",
    entryPrice: 2650,
    exitPrice: 2665,
    positionSize: 0.1,
    contractSize: 100,
    stopLoss: 2645,
    takeProfit: 2670,
    commission: 2,
    swap: 0,
    accountBalance: 10000,
    conversionRate: 1,
    entryDate: "2026-12-20T09:00:00Z",
    exitDate: "2026-12-20T10:30:00Z",
};

describe("Trade Metrics Calculator", () => {
    it("calculates gross profit", () => {
        expect(calculateTradeMetrics(baseTrade).grossPnl).toBe(150);
    });

    it("calculates net profit", () => {
        expect(calculateTradeMetrics(baseTrade).netPnl).toBe(148);
    });

    it("calculates profit percentage", () => {
        expect(calculateTradeMetrics(baseTrade).pnlPercent).toBe(1.48);
    });

    it("calculates risk amount", () => {
        expect(calculateTradeMetrics(baseTrade).riskAmount).toBe(50);
    });

    it("calculates risk percentage", () => {
        expect(calculateTradeMetrics(baseTrade).riskPercent).toBe(0.5);
    });

    it("calculates potential reward", () => {
        expect(calculateTradeMetrics(baseTrade).rewardAmount).toBe(200);
    });

    it("calculates risk reward ratio", () => {
        expect(calculateTradeMetrics(baseTrade).riskRewardRatio).toBe(4);
    });

    it("calculates R-multiple", () => {
        expect(calculateTradeMetrics(baseTrade).rMultiple).toBe(2.96);
    });

    it("calculates trade duration", () => {
        expect(calculateTradeMetrics(baseTrade).durationMinutes).toBe(90);
    });

    it("identifies winning trades", () => {
        expect(calculateTradeMetrics(baseTrade).result).toBe("win");
    });

    it("calculates losing trades", () => {
        const result = calculateTradeMetrics({
            ...baseTrade,
            exitPrice: 2645,
        });

        expect(result.netPnl).toBe(-52);
        expect(result.result).toBe("loss");
    });

    it("calculates profitable short trades", () => {
        const result = calculateTradeMetrics({
            ...baseTrade,
            direction: "short",
            exitPrice: 2635,
            stopLoss: 2655,
            takeProfit: 2630,
        });

        expect(result.netPnl).toBe(148);
        expect(result.riskAmount).toBe(50);
        expect(result.riskRewardRatio).toBe(4);
    });

    it("identifies breakeven trades", () => {
        const result = calculateTradeMetrics({
            ...baseTrade,
            exitPrice: 2650,
            commission: 0,
        });

        expect(result.result).toBe("breakeven");
    });

    it("includes negative swap", () => {
        const result = calculateTradeMetrics({
            ...baseTrade,
            swap: -3,
        });

        expect(result.netPnl).toBe(145);
    });

    it("includes positive swap", () => {
        const result = calculateTradeMetrics({
            ...baseTrade,
            swap: 3,
        });

        expect(result.netPnl).toBe(151);
    });

    it("handles currency conversion", () => {
        const result = calculateTradeMetrics({
            ...baseTrade,
            conversionRate: 1.1,
        });

        expect(result.grossPnl).toBe(165);
        expect(result.netPnl).toBe(163);
    });

    it("handles missing stop loss", () => {
        const trade = { ...baseTrade };

        delete trade.stopLoss;

        const result = calculateTradeMetrics(trade);

        expect(result.riskAmount).toBeNull();
        expect(result.rMultiple).toBeNull();
    });

    it("handles missing take profit", () => {
        const trade = { ...baseTrade };

        delete trade.takeProfit;

        const result = calculateTradeMetrics(trade);

        expect(result.rewardAmount).toBeNull();
        expect(result.riskRewardRatio).toBeNull();
    });

    it("handles zero account balance", () => {
        const result = calculateTradeMetrics({
            ...baseTrade,
            accountBalance: 0,
        });

        expect(result.pnlPercent).toBeNull();
        expect(result.riskPercent).toBeNull();
    });

    it("rejects negative position size", () => {
        expect(() =>
            calculateTradeMetrics({
                ...baseTrade,
                positionSize: -1,
            }),
        ).toThrow();
    });

    it("rejects invalid dates", () => {
        expect(() =>
            calculateTradeMetrics({
                ...baseTrade,
                exitDate: "invalid-date",
            }),
        ).toThrow();
    });

    it("rejects exit before entry", () => {
        expect(() =>
            calculateTradeMetrics({
                ...baseTrade,
                exitDate: "2026-12-19T09:00:00Z",
            }),
        ).toThrow();
    });

    it("rejects zero contract size", () => {
        expect(() =>
            calculateTradeMetrics({
                ...baseTrade,
                contractSize: 0,
            }),
        ).toThrow();
    });

    it("rejects non-finite prices", () => {
        expect(() =>
            calculateTradeMetrics({
                ...baseTrade,
                entryPrice: Infinity,
            }),
        ).toThrow();
    });
});
