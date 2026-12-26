import {
    eachDayOfInterval,
    endOfMonth,
    endOfWeek,
    format,
    getISODay,
    startOfMonth,
    startOfWeek,
} from "date-fns";

import type { Trade } from "../../trade/model/types";
import type { AnalyticsScope, TradeAnalytics } from "../model/types";
import { calculateTradeAnalytics, getScopedTrades } from "./calculateTradeAnalytics";

export const calendarWeekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const calendarWeekdayNames = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
] as const;

export type CalendarDay = {
    key: string;
    date: Date;
    trades: Trade[];
    metrics: TradeAnalytics;
};

export type CalendarWeek = {
    key: string;
    from: Date;
    to: Date;
    days: (CalendarDay | null)[];
    metrics: TradeAnalytics;
};

export type CalendarWeekday = {
    label: string;
    activeDays: number;
    metrics: TradeAnalytics;
};

export function calculateTradingCalendar(
    trades: readonly Trade[],
    scope: AnalyticsScope,
    month: Date,
) {
    const first = startOfMonth(month);
    const last = endOfMonth(month);
    const monthKey = format(first, "yyyy-MM");
    const scoped = getScopedTrades(trades, scope);
    const byDay = new Map<string, Trade[]>();
    const monthTrades: Trade[] = [];

    for (const trade of scoped) {
        const day = format(new Date(trade.closedAt), "yyyy-MM-dd");
        if (day.slice(0, 7) !== monthKey) continue;
        monthTrades.push(trade);
        const existing = byDay.get(day);
        if (existing) existing.push(trade);
        else byDay.set(day, [trade]);
    }

    const days: CalendarDay[] = eachDayOfInterval({ start: first, end: last }).map((date) => {
        const key = format(date, "yyyy-MM-dd");
        const records = byDay.get(key) ?? [];
        return { key, date, trades: records, metrics: calculateTradeAnalytics(records, scope) };
    });

    const activeDays = days.filter((day) => day.trades.length > 0);
    const profitableDays = activeDays.filter((day) => day.metrics.netPnl > 0).length;
    const losingDays = activeDays.filter((day) => day.metrics.netPnl < 0).length;
    const maxAbsDayPnl = activeDays.reduce(
        (max, day) => Math.max(max, Math.abs(day.metrics.netPnl)),
        0,
    );
    const byKey = new Map(days.map((day) => [day.key, day]));

    // ISO weeks are Monday–Sunday. Adjacent-month dates are empty slots, never included in totals.
    const gridDates = eachDayOfInterval({
        start: startOfWeek(first, { weekStartsOn: 1 }),
        end: endOfWeek(last, { weekStartsOn: 1 }),
    });
    const weeks: CalendarWeek[] = [];

    for (let index = 0; index < gridDates.length; index += 7) {
        const dates = gridDates.slice(index, index + 7);
        const cells = dates.map((date) => byKey.get(format(date, "yyyy-MM-dd")) ?? null);
        const included = cells.filter((day): day is CalendarDay => day !== null);
        weeks.push({
            key: format(dates[0], "yyyy-MM-dd"),
            from: included[0].date,
            to: included[included.length - 1].date,
            days: cells,
            metrics: calculateTradeAnalytics(
                included.flatMap((day) => day.trades),
                scope,
            ),
        });
    }

    const weekdays: CalendarWeekday[] = calendarWeekdayNames.map((label, index) => {
        const included = activeDays.filter((day) => getISODay(day.date) === index + 1);
        return {
            label,
            activeDays: included.length,
            metrics: calculateTradeAnalytics(
                included.flatMap((day) => day.trades),
                scope,
            ),
        };
    });

    return {
        monthKey,
        days,
        weeks,
        weekdays,
        overall: calculateTradeAnalytics(monthTrades, scope),
        tradingDays: activeDays.length,
        profitableDays,
        losingDays,
        flatDays: activeDays.length - profitableDays - losingDays,
        maxAbsDayPnl,
        latestTradeDate: scoped.length ? new Date(scoped[scoped.length - 1].closedAt) : null,
    };
}

// Separate 'no trades' from a traded day with exactly zero net P&L.
export function calendarDayTone(day: CalendarDay, maxAbsDayPnl: number): string {
    if (day.trades.length === 0) return "empty";
    if (day.metrics.netPnl === 0) return "flat";
    const ratio = Math.abs(day.metrics.netPnl) / (maxAbsDayPnl || 1);
    const level = ratio <= 1 / 3 ? 1 : ratio <= 2 / 3 ? 2 : 3;
    return `${day.metrics.netPnl > 0 ? "profit" : "loss"}-${level}`;
}
