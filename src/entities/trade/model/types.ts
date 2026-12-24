export type TradeDirection = "long" | "short";

export type TradeResult = "win" | "loss" | "breakeven";

export type TradeSession = "asian" | "london" | "new-york" | "other";

export type TradeEmotion = "calm" | "confident" | "fear" | "greed" | "fomo" | "revenge" | "neutral";

export type TradeFormValues = {
    symbol: string;
    direction: TradeDirection;

    entryPrice: number;
    exitPrice: number;

    positionSize: number;
    contractSize: number;

    stopLoss: number;
    takeProfit: number;

    commission: number;
    swap: number;

    accountBalance: number;
    conversionRate: number;

    openedAt: string;
    closedAt: string;

    strategy?: string;
    setup?: string;
    session?: TradeSession;
    emotion?: TradeEmotion;
    followedPlan?: boolean;

    notes?: string;
};

export type TradeCalculations = {
    grossPnl: number;
    netPnl: number;

    resultPercent: number | null;

    riskAmount: number | null;
    riskPercent: number | null;

    rewardAmount: number | null;
    riskReward: number | null;

    rMultiple: number | null;

    durationMinutes: number;

    result: TradeResult;
};

export type Trade = TradeFormValues &
    TradeCalculations & {
        id: string;
        accountId: string;
        accountCurrency: string;

        screenshots: string[];

        createdAt: string;
        updatedAt: string;
    };

export type CreateTradeInput = TradeFormValues & {
    accountId: string;
    accountCurrency: string;
    screenshots?: string[];
};

export type UpdateTradeInput = {
    id: string;
    changes: Partial<CreateTradeInput>;
};

export type TradeFilters = {
    search: string;
    direction: TradeDirection | "all";
    result: TradeResult | "all";
    strategy: string;
    dateFrom: string;
    dateTo: string;
};

export type TradeSortField =
    "openedAt" | "closedAt" | "symbol" | "netPnl" | "rMultiple" | "durationMinutes";

export type TradeSortDirection = "asc" | "desc";
