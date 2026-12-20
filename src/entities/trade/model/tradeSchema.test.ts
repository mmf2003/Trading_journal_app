import { describe, expect, it } from "vitest";

import { tradeSchema } from "./tradeSchema";

import type { TradeFormValues } from "./types";

const validTrade: TradeFormValues = {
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

    strategy: "SMC",
    setup: "FVG",

    session: "london",
    emotion: "calm",
    followedPlan: true,

    notes: "Valid trade",
};

describe("Trade Schema", () => {
    it("accepts a valid trade", () => {
        expect(tradeSchema.safeParse(validTrade).success).toBe(true);
    });

    it("normalizes the instrument symbol", () => {
        const result = tradeSchema.parse({
            ...validTrade,
            symbol: " xauusd ",
        });

        expect(result.symbol).toBe("XAUUSD");
    });

    it("rejects an empty symbol", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                symbol: "",
            }).success,
        ).toBe(false);
    });

    it.each(["entryPrice", "exitPrice", "positionSize", "contractSize", "conversionRate"] as const)(
        "rejects zero %s",
        (field) => {
            expect(
                tradeSchema.safeParse({
                    ...validTrade,
                    [field]: 0,
                }).success,
            ).toBe(false);
        },
    );

    it("rejects negative commission", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                commission: -5,
            }).success,
        ).toBe(false);
    });

    it("accepts negative swap", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                swap: -5,
            }).success,
        ).toBe(true);
    });

    it("rejects negative account balance", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                accountBalance: -100,
            }).success,
        ).toBe(false);
    });

    it("rejects invalid open date", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                openedAt: "invalid",
            }).success,
        ).toBe(false);
    });

    it("rejects invalid close date", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                closedAt: "invalid",
            }).success,
        ).toBe(false);
    });

    it("rejects closing before opening", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                closedAt: "2026-12-19T09:00:00Z",
            }).success,
        ).toBe(false);
    });

    it("rejects equal opening and closing dates", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                closedAt: validTrade.openedAt,
            }).success,
        ).toBe(false);
    });

    it("rejects invalid long stop loss", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                stopLoss: 2660,
            }).success,
        ).toBe(false);
    });

    it("rejects invalid long take profit", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                takeProfit: 2640,
            }).success,
        ).toBe(false);
    });

    it("accepts a valid short trade", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                direction: "short",
                stopLoss: 2655,
                takeProfit: 2630,
                exitPrice: 2635,
            }).success,
        ).toBe(true);
    });

    it("rejects invalid short stop loss", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                direction: "short",
                stopLoss: 2645,
                takeProfit: 2630,
            }).success,
        ).toBe(false);
    });

    it("rejects invalid short take profit", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                direction: "short",
                stopLoss: 2655,
                takeProfit: 2670,
            }).success,
        ).toBe(false);
    });

    it("rejects invalid trading session", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                session: "invalid",
            }).success,
        ).toBe(false);
    });

    it("rejects invalid emotion", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                emotion: "invalid",
            }).success,
        ).toBe(false);
    });

    it("rejects excessively long notes", () => {
        expect(
            tradeSchema.safeParse({
                ...validTrade,
                notes: "a".repeat(2001),
            }).success,
        ).toBe(false);
    });
});
