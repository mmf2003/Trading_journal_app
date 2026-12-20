import type { TradeCalculations, TradeFormValues } from "../model/types";

import { calculateTradeMetrics } from "./calculateTradeMetrics";

export function calculateTrade(trade: TradeFormValues): TradeCalculations {
    const metrics = calculateTradeMetrics({
        direction: trade.direction,

        entryPrice: trade.entryPrice,
        exitPrice: trade.exitPrice,

        positionSize: trade.positionSize,
        contractSize: trade.contractSize,

        stopLoss: trade.stopLoss,
        takeProfit: trade.takeProfit,

        commission: trade.commission,
        swap: trade.swap,

        accountBalance: trade.accountBalance,
        conversionRate: trade.conversionRate,

        entryDate: trade.openedAt,
        exitDate: trade.closedAt,
    });

    return {
        grossPnl: metrics.grossPnl,
        netPnl: metrics.netPnl,

        resultPercent: metrics.pnlPercent,

        riskAmount: metrics.riskAmount,
        riskPercent: metrics.riskPercent,

        rewardAmount: metrics.rewardAmount,
        riskReward: metrics.riskRewardRatio,

        rMultiple: metrics.rMultiple,

        durationMinutes: metrics.durationMinutes,

        result: metrics.result,
    };
}
