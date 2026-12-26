import { format } from "date-fns";

import type { Trade, TradeEmotion, TradeSession } from "../../trade/model/types";
import type { AnalyticsScope, TradeAnalytics } from "../model/types";
import { calculateTradeAnalytics, getScopedTrades } from "./calculateTradeAnalytics";

export const analyticsDimensions = [
    { key: "strategy", label: "Strategy" },
    { key: "setup", label: "Setup" },
    { key: "session", label: "Session" },
    { key: "emotion", label: "Emotion" },
    { key: "followedPlan", label: "Trading plan" },
] as const;

export type AnalyticsDimension = (typeof analyticsDimensions)[number]["key"];
export type AnalyticsSort = "pnl-desc" | "pnl-asc" | "count" | "win-rate";
export type AnalyticsDateRange = { from: string; to: string };

export type AnalyticsGroup = {
    key: string;
    label: string;
    metrics: TradeAnalytics;
};

const sessionLabels: Record<TradeSession, string> = {
    asian: "Asian",
    london: "London",
    "new-york": "New York",
    other: "Other",
};

const emotionLabels: Record<TradeEmotion, string> = {
    calm: "Calm",
    confident: "Confident",
    fear: "Fear",
    greed: "Greed",
    fomo: "FOMO",
    revenge: "Revenge",
    neutral: "Neutral",
};

function category(trade: Trade, dimension: AnalyticsDimension): { key: string; label: string } {
    let label: string | undefined;

    switch (dimension) {
        case "strategy":
        case "setup":
            label = trade[dimension]?.trim().replace(/\s+/g, " ");
            break;
        case "session":
            label = trade.session ? sessionLabels[trade.session] : undefined;
            break;
        case "emotion":
            label = trade.emotion ? emotionLabels[trade.emotion] : undefined;
            break;
        case "followedPlan":
            label =
                trade.followedPlan === true
                    ? "Followed plan"
                    : trade.followedPlan === false
                      ? "Broke plan"
                      : undefined;
            break;
    }

    return label
        ? {
              key: `recorded:${label.toLowerCase()}`,
              label: label.toLowerCase() === "not recorded" ? `${label} (entered)` : label,
          }
        : { key: "missing", label: "Not recorded" };
}

export function calculateAdvancedAnalytics(
    trades: readonly Trade[],
    scope: AnalyticsScope,
    dimension: AnalyticsDimension,
    range: AnalyticsDateRange = { from: "", to: "" },
) {
    const invalidRange = Boolean(range.from && range.to && range.from > range.to);
    const scoped = invalidRange
        ? []
        : getScopedTrades(trades, scope).filter((trade) => {
              const day = format(new Date(trade.closedAt), "yyyy-MM-dd");
              return (!range.from || day >= range.from) && (!range.to || day <= range.to);
          });

    const buckets = new Map<string, { label: string; trades: Trade[] }>();
    let followed = 0;
    let broken = 0;

    for (const trade of scoped) {
        const { key, label } = category(trade, dimension);
        const existing = buckets.get(key);
        if (existing) existing.trades.push(trade);
        else buckets.set(key, { label, trades: [trade] });

        if (trade.followedPlan === true) followed += 1;
        else if (trade.followedPlan === false) broken += 1;
    }

    const groups: AnalyticsGroup[] = Array.from(buckets, ([key, bucket]) => ({
        key,
        label: bucket.label,
        metrics: calculateTradeAnalytics(bucket.trades, scope),
    }));

    const recorded = followed + broken;
    return {
        invalidRange,
        overall: calculateTradeAnalytics(scoped, scope),
        groups,
        discipline: {
            followed,
            broken,
            missing: scoped.length - recorded,
            recorded,
            rate: recorded > 0 ? Number(((followed / recorded) * 100).toFixed(2)) : null,
        },
    };
}

export function sortAnalyticsGroups(
    groups: readonly AnalyticsGroup[],
    sort: AnalyticsSort,
): AnalyticsGroup[] {
    return [...groups].sort((a, b) => {
        const result =
            sort === "pnl-desc"
                ? b.metrics.netPnl - a.metrics.netPnl
                : sort === "pnl-asc"
                  ? a.metrics.netPnl - b.metrics.netPnl
                  : sort === "count"
                    ? b.metrics.totalTrades - a.metrics.totalTrades
                    : (b.metrics.winRate ?? -1) - (a.metrics.winRate ?? -1);
        return result || a.label.localeCompare(b.label) || a.key.localeCompare(b.key);
    });
}
