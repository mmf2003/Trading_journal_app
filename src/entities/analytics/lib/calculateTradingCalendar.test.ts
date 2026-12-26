import { describe, expect, it } from "vitest";
import { format } from "date-fns";

import { createTrade } from "../../trade/lib/createTrade";
import type { CreateTradeInput, Trade } from "../../trade/model/types";
import { calculateTradingCalendar, calendarDayTone } from "./calculateTradingCalendar";
import { calculateTradeAnalytics } from "./calculateTradeAnalytics";

const scope = { accountId: "default-account", accountCurrency: "USD" };
const month = new Date(2026, 11, 26);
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

function trade(
    pnl: number,
    date = new Date(2026, 11, 1, 9),
    changes: Partial<CreateTradeInput> = {},
): Trade {
    return createTrade({
        ...base,
        exitPrice: base.entryPrice + pnl,
        openedAt: new Date(date.getTime() - 3600000).toISOString(),
        closedAt: date.toISOString(),
        ...changes,
    });
}

const calculate = (trades: Trade[], date = month) => calculateTradingCalendar(trades, scope, date);

describe("Trading calendar analytics", () => {
    it("returns every day of the month and zero totals for an empty journal", () => {
        const data = calculate([]);
        expect(data.days).toHaveLength(31);
        expect(data.overall.totalTrades).toBe(0);
        expect(data.overall.winRate).toBeNull();
        expect(data.tradingDays).toBe(0);
        expect(data.latestTradeDate).toBeNull();
        expect(data.weekdays).toHaveLength(7);
    });

    it("builds Monday-first weeks with blank cells outside the month", () => {
        const data = calculate([]);
        expect(data.weeks).toHaveLength(5);
        expect(data.weeks[0].days.map((day) => day?.key ?? null)).toEqual([
            null,
            "2026-12-01",
            "2026-12-02",
            "2026-12-03",
            "2026-12-04",
            "2026-12-05",
            "2026-12-06",
        ]);
        expect(data.weeks[4].days.slice(4)).toEqual([null, null, null]);
    });

    it("supports a four-week February", () => {
        const data = calculate([], new Date(2027, 1, 1));
        expect(data.days).toHaveLength(28);
        expect(data.weeks).toHaveLength(4);
        expect(data.weeks.every((week) => week.days.every(Boolean))).toBe(true);
    });

    it("supports leap-day February", () => {
        const data = calculate([trade(7, new Date(2028, 1, 29, 12))], new Date(2028, 1, 3));
        expect(data.days).toHaveLength(29);
        expect(data.days[28].key).toBe("2028-02-29");
        expect(data.days[28].metrics.netPnl).toBe(7);
    });

    it("supports a six-week month", () => {
        const data = calculate([], new Date(2026, 7, 1));
        expect(data.weeks).toHaveLength(6);
        expect(data.weeks.flatMap((week) => week.days).filter(Boolean)).toHaveLength(31);
    });

    it("groups by local closing day even when a trade opened the preceding day", () => {
        const data = calculate([
            trade(13, new Date(2026, 11, 2, 0, 5)),
            trade(17, new Date(2026, 11, 2, 23, 59)),
        ]);
        expect(data.days[0].trades).toHaveLength(0);
        expect(data.days[1].metrics.netPnl).toBe(30);
        expect(data.days[1].trades).toHaveLength(2);
    });

    it("excludes previous and next-month trades, including within the outer weeks", () => {
        const data = calculate([
            trade(100, new Date(2026, 10, 30, 23, 59)),
            trade(20, new Date(2026, 11, 1, 0, 1)),
            trade(-10, new Date(2026, 11, 31, 23, 59)),
            trade(100, new Date(2027, 0, 1, 0, 1)),
        ]);
        expect(data.overall.netPnl).toBe(10);
        expect(data.weeks[0].metrics.netPnl).toBe(20);
        expect(data.weeks[4].metrics.netPnl).toBe(-10);
        expect(format(data.weeks[0].from, "yyyy-MM-dd")).toBe("2026-12-01");
        expect(format(data.weeks[4].to, "yyyy-MM-dd")).toBe("2026-12-31");
    });

    it("separates account IDs and currencies", () => {
        const data = calculate([
            trade(10),
            trade(20, undefined, { accountCurrency: "EUR" }),
            trade(30, undefined, { accountId: "funded" }),
        ]);
        expect(data.overall.totalTrades).toBe(1);
        expect(data.overall.netPnl).toBe(10);
    });

    it("uses net P&L including commission and swap, with breakeven in the win-rate denominator", () => {
        const data = calculate([
            trade(20, undefined, { commission: 5, swap: -2 }),
            trade(3, undefined, { commission: 3 }),
            trade(2, undefined, { commission: 5 }),
        ]);
        expect(data.days[0].metrics).toMatchObject({
            netPnl: 10,
            winningTrades: 1,
            losingTrades: 1,
            breakevenTrades: 1,
            winRate: 33.33,
        });
    });

    it("counts profitable, losing and flat trading days independently of trade outcomes", () => {
        const data = calculate([
            trade(40),
            trade(-10),
            trade(-20, new Date(2026, 11, 2, 9)),
            trade(20, new Date(2026, 11, 3, 9)),
            trade(-20, new Date(2026, 11, 3, 10)),
        ]);
        expect(data).toMatchObject({
            tradingDays: 3,
            profitableDays: 1,
            losingDays: 1,
            flatDays: 1,
            maxAbsDayPnl: 30,
        });
        expect(data.days[2].metrics.breakevenTrades).toBe(0);
    });

    it("distinguishes empty and flat heatmap cells", () => {
        const data = calculate([trade(0)]);
        expect(calendarDayTone(data.days[0], data.maxAbsDayPnl)).toBe("flat");
        expect(calendarDayTone(data.days[1], data.maxAbsDayPnl)).toBe("empty");
    });

    it("sets signed heat intensity on a shared absolute monthly scale", () => {
        const data = calculate([
            trade(10),
            trade(20, new Date(2026, 11, 2, 9)),
            trade(30, new Date(2026, 11, 3, 9)),
            trade(-10, new Date(2026, 11, 4, 9)),
            trade(-20, new Date(2026, 11, 5, 9)),
            trade(-30, new Date(2026, 11, 6, 9)),
        ]);
        expect(data.days.slice(0, 6).map((day) => calendarDayTone(day, data.maxAbsDayPnl))).toEqual(
            ["profit-1", "profit-2", "profit-3", "loss-1", "loss-2", "loss-3"],
        );
    });

    it("groups weekdays across weeks with sample size and correct win rate", () => {
        const data = calculate([
            trade(10, new Date(2026, 11, 7, 9)),
            trade(-5, new Date(2026, 11, 14, 9)),
            trade(0, new Date(2026, 11, 14, 10)),
            trade(30, new Date(2026, 11, 6, 9)),
        ]);
        expect(data.weekdays[0]).toMatchObject({
            label: "Monday",
            activeDays: 2,
            metrics: { totalTrades: 3, netPnl: 5, winRate: 33.33 },
        });
        expect(data.weekdays[6]).toMatchObject({
            label: "Sunday",
            activeDays: 1,
            metrics: { totalTrades: 1, netPnl: 30 },
        });
        expect(data.weekdays[1].metrics.winRate).toBeNull();
    });

    it("reconciles daily, weekly and weekday totals with the core analytics engine", () => {
        const records = [
            trade(10),
            trade(-20, new Date(2026, 11, 10, 9)),
            trade(50, new Date(2026, 11, 20, 9)),
            trade(0, new Date(2026, 11, 31, 9)),
        ];
        const data = calculate(records);
        expect(data.overall).toEqual(calculateTradeAnalytics(records, scope));
        for (const groups of [data.days, data.weeks, data.weekdays]) {
            expect(groups.reduce((sum, group) => sum + group.metrics.netPnl, 0)).toBe(40);
            expect(groups.reduce((sum, group) => sum + group.metrics.totalTrades, 0)).toBe(4);
        }
    });

    it("finds the latest scoped trade even outside the displayed month", () => {
        const records = [
            trade(1, new Date(2026, 11, 1)),
            trade(2, new Date(2027, 0, 5, 9)),
            trade(3, new Date(2027, 1, 2), { accountCurrency: "EUR" }),
        ];
        expect(format(calculate(records).latestTradeDate!, "yyyy-MM-dd")).toBe("2027-01-05");
    });

    it("sorts day details chronologically and does not mutate input trades or date", () => {
        const records = [trade(20, new Date(2026, 11, 2, 19)), trade(10, new Date(2026, 11, 2, 8))];
        const copy = structuredClone(records);
        const originalMonth = month.getTime();
        const data = calculate(records);
        expect(data.days[1].trades.map((item) => item.netPnl)).toEqual([10, 20]);
        expect(records).toEqual(copy);
        expect(month.getTime()).toBe(originalMonth);
    });
});
