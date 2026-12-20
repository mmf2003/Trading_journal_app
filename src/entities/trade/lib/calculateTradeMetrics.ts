export interface TradeMetricsInput {
    direction: "long" | "short";
    entryPrice: number;
    exitPrice: number;
    positionSize: number;
    contractSize: number;
    stopLoss?: number;
    takeProfit?: number;
    commission: number;
    swap: number;
    accountBalance: number;
    conversionRate: number;
    entryDate: string;
    exitDate: string;
}

export interface TradeMetrics {
    grossPnl: number;
    netPnl: number;
    pnlPercent: number | null;
    riskAmount: number | null;
    riskPercent: number | null;
    rewardAmount: number | null;
    riskRewardRatio: number | null;
    rMultiple: number | null;
    durationMinutes: number;
    result: "win" | "loss" | "breakeven";
}

function round(value: number, decimals = 2): number {
    return Number(value.toFixed(decimals));
}

export function calculateTradeMetrics(trade: TradeMetricsInput): TradeMetrics {
    const numericValues = [
        trade.entryPrice,
        trade.exitPrice,
        trade.positionSize,
        trade.contractSize,
        trade.commission,
        trade.swap,
        trade.accountBalance,
        trade.conversionRate,
    ];

    if (!numericValues.every(Number.isFinite)) {
        throw new Error("Invalid numeric trade values.");
    }

    if (
        trade.entryPrice <= 0 ||
        trade.exitPrice <= 0 ||
        trade.positionSize <= 0 ||
        trade.contractSize <= 0 ||
        trade.conversionRate <= 0 ||
        trade.commission < 0 ||
        trade.accountBalance < 0
    ) {
        throw new Error("Invalid trade parameters.");
    }

    const directionMultiplier = trade.direction === "long" ? 1 : -1;

    const quantity = trade.positionSize * trade.contractSize * trade.conversionRate;

    const priceDifference = (trade.exitPrice - trade.entryPrice) * directionMultiplier;

    const grossPnl = priceDifference * quantity;

    const netPnl = round(grossPnl - trade.commission + trade.swap);

    const riskDistance =
        trade.stopLoss !== undefined
            ? (trade.entryPrice - trade.stopLoss) * directionMultiplier
            : null;

    const riskAmount = riskDistance !== null && riskDistance > 0 ? riskDistance * quantity : null;

    const rewardDistance =
        trade.takeProfit !== undefined
            ? (trade.takeProfit - trade.entryPrice) * directionMultiplier
            : null;

    const rewardAmount =
        rewardDistance !== null && rewardDistance > 0 ? rewardDistance * quantity : null;

    const pnlPercent = trade.accountBalance > 0 ? (netPnl / trade.accountBalance) * 100 : null;

    const riskPercent =
        trade.accountBalance > 0 && riskAmount !== null
            ? (riskAmount / trade.accountBalance) * 100
            : null;

    const riskRewardRatio =
        riskAmount !== null && rewardAmount !== null ? rewardAmount / riskAmount : null;

    const rMultiple = riskAmount !== null ? netPnl / riskAmount : null;

    const entryTime = new Date(trade.entryDate).getTime();

    const exitTime = new Date(trade.exitDate).getTime();

    if (!Number.isFinite(entryTime) || !Number.isFinite(exitTime) || exitTime < entryTime) {
        throw new Error("Invalid trade dates.");
    }

    const durationMinutes = (exitTime - entryTime) / 60000;

    const result = netPnl > 0 ? "win" : netPnl < 0 ? "loss" : "breakeven";

    return {
        grossPnl: round(grossPnl),
        netPnl,
        pnlPercent: pnlPercent !== null ? round(pnlPercent) : null,
        riskAmount: riskAmount !== null ? round(riskAmount) : null,
        riskPercent: riskPercent !== null ? round(riskPercent) : null,
        rewardAmount: rewardAmount !== null ? round(rewardAmount) : null,
        riskRewardRatio: riskRewardRatio !== null ? round(riskRewardRatio) : null,
        rMultiple: rMultiple !== null ? round(rMultiple) : null,
        durationMinutes: round(durationMinutes),
        result,
    };
}
