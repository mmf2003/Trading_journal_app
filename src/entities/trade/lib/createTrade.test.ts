import { describe, expect, it } from "vitest";

import { createTrade } from "./createTrade";

import type { CreateTradeInput } from "../model/types";

const input: CreateTradeInput = {
    symbol: "XAUUSD",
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

    openedAt: "2026-12-20T09:00:00Z",
    closedAt: "2026-12-20T10:30:00Z",

    accountId: "default-account",
    accountCurrency: "USD",
};

describe("Create Trade", () => {
    it("creates a trade with an ID", () => {
        const trade = createTrade(input);

        expect(trade.id).toBeTruthy();
    });

    it("generates unique IDs", () => {
        expect(createTrade(input).id).not.toBe(createTrade(input).id);
    });

    it("preserves the account ID", () => {
        expect(createTrade(input).accountId).toBe("default-account");
    });

    it("preserves account currency", () => {
        expect(createTrade(input).accountCurrency).toBe("USD");
    });

    it("calculates net profit", () => {
        expect(createTrade(input).netPnl).toBe(148);
    });

    it("calculates account return", () => {
        expect(createTrade(input).resultPercent).toBe(1.48);
    });

    it("calculates risk reward", () => {
        expect(createTrade(input).riskReward).toBe(4);
    });

    it("calculates R-multiple", () => {
        expect(createTrade(input).rMultiple).toBe(2.96);
    });

    it("assigns the trade result", () => {
        expect(createTrade(input).result).toBe("win");
    });

    it("initializes screenshots", () => {
        expect(createTrade(input).screenshots).toEqual([]);
    });

    it("adds valid timestamps", () => {
        const trade = createTrade(input);

        expect(Number.isFinite(Date.parse(trade.createdAt))).toBe(true);

        expect(trade.updatedAt).toBe(trade.createdAt);
    });

    it("normalizes execution dates", () => {
        expect(createTrade(input).openedAt).toBe("2026-12-20T09:00:00.000Z");
    });

    it("rejects invalid trade data", () => {
        expect(() =>
            createTrade({
                ...input,
                positionSize: -1,
            }),
        ).toThrow();
    });
});
