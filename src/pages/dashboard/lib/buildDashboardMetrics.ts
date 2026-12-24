import type { TradeAnalytics } from "../../../entities/analytics/model/types";
import type { MetricCardProps } from "../../../shared/ui/metric-card/MetricCard";

const numberFormat = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

function number(value: number | null, signed = false): string {
    if (value === null) return "—";
    const normalized = value === 0 ? 0 : value;
    return `${signed && normalized > 0 ? "+" : ""}${numberFormat.format(normalized)}`;
}

function money(value: number | null, currency: string, signed = false): string {
    return value === null ? "—" : `${number(value, signed)} ${currency}`;
}

function trend(value: number | null): MetricCardProps["trend"] {
    return value === null || value === 0 ? "neutral" : value > 0 ? "positive" : "negative";
}

function profitFactor(analytics: TradeAnalytics): string {
    return analytics.profitFactorStatus === "unbounded" ? "∞" : number(analytics.profitFactor);
}

export function buildDashboardMetrics(analytics: TradeAnalytics): MetricCardProps[] {
    const currency = analytics.scope.accountCurrency;

    return [
        {
            title: "Net P&L",
            value: money(analytics.netPnl, currency, true),
            description: "After commissions and swaps",
            trend: trend(analytics.netPnl),
        },
        {
            title: "Win Rate",
            value: analytics.winRate === null ? "—" : `${number(analytics.winRate)}%`,
            description: `${analytics.winningTrades} of ${analytics.totalTrades} ${analytics.totalTrades === 1 ? "trade" : "trades"} won`,
        },
        {
            title: "Profit Factor",
            value: profitFactor(analytics),
            description:
                analytics.profitFactorStatus === "unbounded"
                    ? "No losing trades"
                    : analytics.profitFactorStatus === "unavailable"
                      ? "No winning or losing trades"
                      : "Winning P&L / losing P&L",
        },
        {
            title: "Total Trades",
            value: analytics.totalTrades.toLocaleString("en-US"),
            description: `${analytics.winningTrades} ${analytics.winningTrades === 1 ? "win" : "wins"} · ${analytics.losingTrades} ${analytics.losingTrades === 1 ? "loss" : "losses"} · ${analytics.breakevenTrades} breakeven`,
        },
        {
            title: "Expectancy",
            value: money(analytics.expectancy, currency, true),
            description: "Average net P&L per trade",
            trend: trend(analytics.expectancy),
        },
        {
            title: "Average R-Multiple",
            value:
                analytics.averageRMultiple === null
                    ? "—"
                    : `${number(analytics.averageRMultiple, true)} R`,
            description: `Trades with recorded R: ${analytics.rMultipleCount}`,
            trend: trend(analytics.averageRMultiple),
        },
        {
            title: "Average Risk/Reward",
            value:
                analytics.averageRiskReward === null
                    ? "—"
                    : `1:${number(analytics.averageRiskReward)}`,
            description: `Trades with planned R/R: ${analytics.riskRewardCount}`,
        },
        {
            title: "Average Win",
            value: money(analytics.averageWin, currency, true),
            description: "Average net profit on winning trades",
            trend: trend(analytics.averageWin),
        },
        {
            title: "Average Loss",
            value: money(analytics.averageLoss === null ? null : -analytics.averageLoss, currency),
            description: "Average net loss on losing trades",
            trend:
                analytics.averageLoss === null || analytics.averageLoss === 0
                    ? "neutral"
                    : "negative",
        },
    ];
}
