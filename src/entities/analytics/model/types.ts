export type AnalyticsScope = Readonly<{
    accountId: string;
    accountCurrency: string;
}>;

export type ProfitFactorStatus = "finite" | "unbounded" | "unavailable";

export type AnalyticsStreak = {
    result: "win" | "loss" | null;
    count: number;
};

export type TradeAnalytics = {
    scope: AnalyticsScope;

    totalTrades: number;
    winningTrades: number;
    losingTrades: number;
    breakevenTrades: number;
    winRate: number | null;

    grossTradingPnl: number;
    totalCommission: number;
    totalSwap: number;
    netPnl: number;
    totalWinningPnl: number;
    totalLosingPnl: number;

    profitFactor: number | null;
    profitFactorStatus: ProfitFactorStatus;
    averageWin: number | null;
    averageLoss: number | null;
    largestWin: number | null;
    largestLoss: number | null;
    expectancy: number | null;

    averageRMultiple: number | null;
    rMultipleCount: number;
    averageRiskReward: number | null;
    riskRewardCount: number;
    averageDurationMinutes: number | null;

    maxWinStreak: number;
    maxLossStreak: number;
    currentStreak: AnalyticsStreak;
};
