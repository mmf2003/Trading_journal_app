import type { Trade } from "../../trade/model/types";
import type { AnalyticsScope, AnalyticsStreak, TradeAnalytics } from "../model/types";

function round(value: number): number {
    const rounded = Number(value.toFixed(2));
    return rounded === 0 ? 0 : rounded;
}

function average(sum: number, count: number): number | null {
    return count > 0 ? round(sum / count) : null;
}

export function getAnalyticsScopes(trades: readonly Trade[]): AnalyticsScope[] {
    const scopes = new Map<string, AnalyticsScope>();

    for (const { accountId, accountCurrency } of trades) {
        const key = JSON.stringify([accountId, accountCurrency]);
        scopes.set(key, { accountId, accountCurrency });
    }

    return [...scopes.values()].sort(
        (left, right) =>
            left.accountId.localeCompare(right.accountId) ||
            left.accountCurrency.localeCompare(right.accountCurrency),
    );
}

export function getScopedTrades(trades: readonly Trade[], scope: AnalyticsScope): Trade[] {
    return trades
        .filter(
            (trade) =>
                trade.accountId === scope.accountId &&
                trade.accountCurrency === scope.accountCurrency,
        )
        .sort(
            (left, right) =>
                Date.parse(left.closedAt) - Date.parse(right.closedAt) ||
                Date.parse(left.openedAt) - Date.parse(right.openedAt) ||
                (left.id < right.id ? -1 : left.id > right.id ? 1 : 0),
        );
}

export function calculateTradeAnalytics(
    trades: readonly Trade[],
    scope: AnalyticsScope,
): TradeAnalytics {
    return calculateScopedTradeAnalytics(getScopedTrades(trades, scope), scope);
}

/** Expects trades already scoped and ordered by close time, open time and ID. */
export function calculateScopedTradeAnalytics(
    scoped: readonly Trade[],
    scope: AnalyticsScope,
): TradeAnalytics {
    const totalTrades = scoped.length;

    let winningTrades = 0;
    let losingTrades = 0;
    let breakevenTrades = 0;

    let grossTradingPnl = 0;
    let totalCommission = 0;
    let totalSwap = 0;
    let totalWinningPnl = 0;
    let totalLosingPnl = 0;
    let largestWin: number | null = null;
    let largestLoss: number | null = null;

    let rMultipleSum = 0;
    let rMultipleCount = 0;
    let riskRewardSum = 0;
    let riskRewardCount = 0;
    let durationSum = 0;

    let maxWinStreak = 0;
    let maxLossStreak = 0;
    let currentStreak: AnalyticsStreak = { result: null, count: 0 };

    for (const trade of scoped) {
        grossTradingPnl += trade.grossPnl;
        totalCommission += trade.commission;
        totalSwap += trade.swap;
        durationSum += trade.durationMinutes;

        if (trade.rMultiple !== null) {
            rMultipleSum += trade.rMultiple;
            rMultipleCount += 1;
        }

        if (trade.riskReward !== null) {
            riskRewardSum += trade.riskReward;
            riskRewardCount += 1;
        }

        // Classify trades by the net result, including commission and swap.
        if (trade.netPnl > 0) {
            winningTrades += 1;
            totalWinningPnl += trade.netPnl;
            largestWin = Math.max(largestWin ?? 0, trade.netPnl);
            currentStreak = {
                result: "win",
                count: currentStreak.result === "win" ? currentStreak.count + 1 : 1,
            };
            maxWinStreak = Math.max(maxWinStreak, currentStreak.count);
        } else if (trade.netPnl < 0) {
            const loss = Math.abs(trade.netPnl);
            losingTrades += 1;
            totalLosingPnl += loss;
            largestLoss = Math.max(largestLoss ?? 0, loss);
            currentStreak = {
                result: "loss",
                count: currentStreak.result === "loss" ? currentStreak.count + 1 : 1,
            };
            maxLossStreak = Math.max(maxLossStreak, currentStreak.count);
        } else {
            breakevenTrades += 1;
            currentStreak = { result: null, count: 0 };
        }
    }

    const netPnl = totalWinningPnl - totalLosingPnl;

    return {
        scope: { ...scope },
        totalTrades,
        winningTrades,
        losingTrades,
        breakevenTrades,
        winRate: average(winningTrades * 100, totalTrades),

        grossTradingPnl: round(grossTradingPnl),
        totalCommission: round(totalCommission),
        totalSwap: round(totalSwap),
        netPnl: round(netPnl),
        totalWinningPnl: round(totalWinningPnl),
        totalLosingPnl: round(totalLosingPnl),

        profitFactor: totalLosingPnl > 0 ? round(totalWinningPnl / totalLosingPnl) : null,
        profitFactorStatus:
            totalLosingPnl > 0 ? "finite" : totalWinningPnl > 0 ? "unbounded" : "unavailable",
        averageWin: average(totalWinningPnl, winningTrades),
        averageLoss: average(totalLosingPnl, losingTrades),
        largestWin: largestWin === null ? null : round(largestWin),
        largestLoss: largestLoss === null ? null : round(largestLoss),
        expectancy: average(netPnl, totalTrades),

        averageRMultiple: average(rMultipleSum, rMultipleCount),
        rMultipleCount,
        averageRiskReward: average(riskRewardSum, riskRewardCount),
        riskRewardCount,
        averageDurationMinutes: average(durationSum, totalTrades),

        maxWinStreak,
        maxLossStreak,
        currentStreak,
    };
}
