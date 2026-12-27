import { describe, expect, it } from "vitest";
import { calculateTrade } from "../../../entities/trade/lib/calculateTrade";
import { tradeRecordSchema } from "../../../entities/trade/model/tradeRecordSchema";
import { defaultSettings } from "../__tests__/fixtures";
import { parseBackup, serializeBackup } from "../model/backupSchema";
import {
    createDemoBackup,
    DEMO_ACCOUNT_ID,
    DEMO_TRADE_COUNT,
    DEMO_STRATEGY_COUNT,
} from "./demoBackup";

const now = new Date("2026-12-27T14:00:00.000Z");

describe("Synthetic demo journal", () => {
    it("creates the intended number of valid, portable records", () => {
        const demo = createDemoBackup(defaultSettings, now);
        expect(demo.trades).toHaveLength(DEMO_TRADE_COUNT);
        expect(demo.strategies).toHaveLength(DEMO_STRATEGY_COUNT);
        expect(parseBackup(serializeBackup(demo))).toEqual(demo);
        demo.trades.forEach((trade) => {
            expect(tradeRecordSchema.safeParse(trade).success).toBe(true);
            expect(trade).toMatchObject(calculateTrade(trade));
        });
    });

    it("uses a separate USD account regardless of the current user's currency", () => {
        const settings = { ...defaultSettings, currency: "EUR" as const, initialBalance: 12345 };
        const demo = createDemoBackup(settings, now);
        expect(demo.settings).toEqual(settings);
        expect(
            demo.trades.every(
                (trade) => trade.accountId === DEMO_ACCOUNT_ID && trade.accountCurrency === "USD",
            ),
        ).toBe(true);
        expect(demo.trades[0].accountBalance).toBe(10000);
    });

    it("uses stable unique IDs across different dates", () => {
        const first = createDemoBackup(defaultSettings, now);
        const next = createDemoBackup(defaultSettings, new Date("2027-01-01T00:00:00Z"));
        const ids = first.trades.map((trade) => trade.id);
        expect(new Set(ids).size).toBe(DEMO_TRADE_COUNT);
        expect(next.trades.map((trade) => trade.id)).toEqual(ids);
        expect(next.strategies.map((strategy) => strategy.id)).toEqual(
            first.strategies.map((strategy) => strategy.id),
        );
        expect(createDemoBackup(defaultSettings, now)).toEqual(first);
    });

    it("contains a realistic variety of synthetic inputs and all outcome types", () => {
        const { trades, strategies } = createDemoBackup(defaultSettings, now);
        expect(new Set(trades.map((trade) => trade.symbol)).size).toBe(4);
        expect(new Set(trades.map((trade) => trade.direction))).toEqual(new Set(["long", "short"]));
        expect(new Set(trades.map((trade) => trade.session)).size).toBe(3);
        expect(new Set(trades.map((trade) => trade.followedPlan))).toEqual(new Set([true, false]));
        expect(trades.filter((trade) => trade.result === "win")).toHaveLength(20);
        expect(trades.filter((trade) => trade.result === "loss")).toHaveLength(16);
        expect(trades.filter((trade) => trade.result === "breakeven")).toHaveLength(4);
        expect(
            trades.every((trade) =>
                strategies.some((strategy) => strategy.name === trade.strategy),
            ),
        ).toBe(true);
        expect(
            trades.every(
                (trade) => trade.notes?.includes("Synthetic") && trade.screenshots.length === 0,
            ),
        ).toBe(true);
    });

    it("uses completed chronological trades with consistent running balances", () => {
        const { trades } = createDemoBackup(defaultSettings, now);
        let expectedBalance = 10000;
        let previousDate = 0;
        for (const trade of trades) {
            expect(trade.accountBalance).toBe(expectedBalance);
            expect(Date.parse(trade.openedAt)).toBeGreaterThan(previousDate);
            expect(Date.parse(trade.closedAt)).toBeGreaterThan(Date.parse(trade.openedAt));
            expect(Date.parse(trade.closedAt)).toBeLessThan(now.getTime());
            expectedBalance = Number((expectedBalance + trade.netPnl).toFixed(2));
            previousDate = Date.parse(trade.closedAt);
        }
        expect(Date.parse(trades[0].openedAt)).toBeGreaterThan(now.getTime() - 62 * 86400000);
    });

    it("rejects an invalid date", () => {
        expect(() => createDemoBackup(defaultSettings, new Date(NaN))).toThrow("Invalid demo date");
    });
});
