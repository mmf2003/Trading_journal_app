import { format } from "date-fns";

import type { Trade, TradeResult } from "../../trade/model/types";
import type { AnalyticsScope } from "../model/types";
import { getScopedTrades } from "./calculateTradeAnalytics";

export type PerformanceBucket = {
    key: string;
    label: string;
    count: number;
    wins: number;
    losses: number;
    breakeven: number;
    netPnl: number;
    winRate: number | null;
};

export type DistributionBucket = {
    key: TradeResult;
    label: string;
    count: number;
    percent: number | null;
};

export type PerformanceChartsData = {
    daily: PerformanceBucket[];
    monthly: PerformanceBucket[];
    distribution: DistributionBucket[];
    directions: PerformanceBucket[];
    symbols: PerformanceBucket[];
    totalTrades: number;
};

function round(value: number): number {
    const rounded = Number(value.toFixed(2));
    return rounded === 0 ? 0 : rounded;
}

function bucket(key: string, label = key): PerformanceBucket {
    return {
        key,
        label,
        count: 0,
        wins: 0,
        losses: 0,
        breakeven: 0,
        netPnl: 0,
        winRate: null,
    };
}

function add(target: PerformanceBucket, trade: Trade): void {
    target.count += 1;
    target.netPnl += trade.netPnl;

    if (trade.netPnl > 0) target.wins += 1;
    else if (trade.netPnl < 0) target.losses += 1;
    else target.breakeven += 1;
}

function addToMap(map: Map<string, PerformanceBucket>, key: string, trade: Trade): void {
    const target = map.get(key) ?? bucket(key);
    add(target, trade);
    map.set(key, target);
}

function finish(target: PerformanceBucket): PerformanceBucket {
    return {
        ...target,
        netPnl: round(target.netPnl),
        winRate: target.count > 0 ? round((target.wins / target.count) * 100) : null,
    };
}

function chronological(map: Map<string, PerformanceBucket>): PerformanceBucket[] {
    return [...map.values()].map(finish).sort((left, right) => left.key.localeCompare(right.key));
}

export function calculatePerformanceCharts(
    trades: readonly Trade[],
    scope: AnalyticsScope,
): PerformanceChartsData {
    return calculateScopedPerformanceCharts(getScopedTrades(trades, scope));
}

/** Expects trades already scoped and ordered by close time, open time and ID. */
export function calculateScopedPerformanceCharts(scoped: readonly Trade[]): PerformanceChartsData {
    const daily = new Map<string, PerformanceBucket>();
    const monthly = new Map<string, PerformanceBucket>();
    const symbols = new Map<string, PerformanceBucket>();

    const long = bucket("long", "Long");
    const short = bucket("short", "Short");
    const total = bucket("total");

    for (const trade of scoped) {
        // Match the local closing date used by Trading History filters.
        const day = format(new Date(trade.closedAt), "yyyy-MM-dd");
        addToMap(daily, day, trade);
        addToMap(monthly, day.slice(0, 7), trade);
        addToMap(symbols, trade.symbol.trim().toUpperCase(), trade);
        add(trade.direction === "long" ? long : short, trade);
        add(total, trade);
    }

    function distribution(key: TradeResult, label: string, count: number): DistributionBucket {
        return {
            key,
            label,
            count,
            percent: total.count > 0 ? round((count / total.count) * 100) : null,
        };
    }

    return {
        daily: chronological(daily),
        monthly: chronological(monthly),
        distribution: [
            distribution("win", "Wins", total.wins),
            distribution("loss", "Losses", total.losses),
            distribution("breakeven", "Breakeven", total.breakeven),
        ],
        directions: [finish(long), finish(short)],
        symbols: [...symbols.values()]
            .map(finish)
            .sort((left, right) => right.netPnl - left.netPnl || left.key.localeCompare(right.key)),
        totalTrades: total.count,
    };
}
