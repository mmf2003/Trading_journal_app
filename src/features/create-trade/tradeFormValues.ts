import { format } from "date-fns";

import type { Trade, TradeFormValues } from "../../entities/trade/model/types";

// datetime-local displays local wall time, not UTC.
function toLocalDateTime(value: string): string {
    return format(new Date(value), "yyyy-MM-dd'T'HH:mm:ss.SSS");
}

export function getTradeFormValues(trade: Trade): TradeFormValues {
    return {
        symbol: trade.symbol,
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
        openedAt: toLocalDateTime(trade.openedAt),
        closedAt: toLocalDateTime(trade.closedAt),
        strategy: trade.strategy ?? "",
        setup: trade.setup ?? "",
        session: trade.session,
        emotion: trade.emotion,
        followedPlan: trade.followedPlan,
        notes: trade.notes ?? "",
    };
}

function normalizeDate(value: string, original: string): string {
    const timestamp = Date.parse(value);

    if (!Number.isFinite(timestamp)) return value;

    // Preserve the exact instant if the local input was not changed.
    if (timestamp === Date.parse(toLocalDateTime(original))) return original;

    return new Date(timestamp).toISOString();
}

export function normalizeEditValues(values: TradeFormValues, original: Trade): TradeFormValues {
    return {
        ...values,
        openedAt: normalizeDate(values.openedAt, original.openedAt),
        closedAt: normalizeDate(values.closedAt, original.closedAt),
    };
}
