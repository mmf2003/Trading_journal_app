import {
    calculateTradeAnalytics,
    getScopedTrades,
} from "../../analytics/lib/calculateTradeAnalytics";
import type { AnalyticsScope, TradeAnalytics } from "../../analytics/model/types";
import type { Trade } from "../../trade/model/types";
import { strategyNameKey, type Strategy } from "../model/strategySchema";

export type StrategyReport = {
    key: string;
    label: string;
    strategy: Strategy | null;
    trades: Trade[];
    metrics: TradeAnalytics;
};

export type StrategySort = "name" | "pnl" | "count" | "win-rate";

export function buildStrategyReports(
    strategies: readonly Strategy[],
    trades: readonly Trade[],
    scope: AnalyticsScope,
) {
    const buckets = new Map<
        string,
        { label: string; strategy: Strategy | null; trades: Trade[] }
    >();
    for (const strategy of strategies) {
        buckets.set(strategyNameKey(strategy.name), { label: strategy.name, strategy, trades: [] });
    }

    const scoped = getScopedTrades(trades, scope);
    let unassigned = 0;
    for (const trade of scoped) {
        const key = strategyNameKey(trade.strategy ?? "");
        if (!key) {
            unassigned += 1;
            continue;
        }
        const existing = buckets.get(key);
        if (existing) existing.trades.push(trade);
        else
            buckets.set(key, {
                label: trade.strategy!.trim().replace(/\s+/g, " "),
                strategy: null,
                trades: [trade],
            });
    }

    const rows: StrategyReport[] = Array.from(buckets, ([key, bucket]) => ({
        key,
        ...bucket,
        metrics: calculateTradeAnalytics(bucket.trades, scope),
    }));
    return { rows, unassigned };
}

export function sortStrategyReports(
    rows: readonly StrategyReport[],
    sort: StrategySort,
): StrategyReport[] {
    return [...rows].sort((left, right) => {
        const result =
            sort === "pnl"
                ? right.metrics.netPnl - left.metrics.netPnl
                : sort === "count"
                  ? right.metrics.totalTrades - left.metrics.totalTrades
                  : sort === "win-rate"
                    ? (right.metrics.winRate ?? -1) - (left.metrics.winRate ?? -1)
                    : 0;
        return result || left.label.localeCompare(right.label) || left.key.localeCompare(right.key);
    });
}
