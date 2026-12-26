import type { Trade } from "../../../entities/trade/model/types";

function csvCell(value: string | number | boolean | null | undefined): string {
    if (value === null || value === undefined) return "";
    if (typeof value !== "string") return String(value);
    // Prevent spreadsheet formulas in user-entered text (including leading whitespace).
    let start = 0;
    while (start < value.length && (value.charCodeAt(start) <= 31 || /\s/.test(value[start]))) {
        start += 1;
    }
    const formula = /^[=+\-@]/.test(value.slice(start)) || /^[\t\r\n]/.test(value);
    const text = formula ? `'${value}` : value;
    return `"${text.replace(/"/g, '""')}"`;
}

export const CSV_COLUMNS = [
    "id",
    "account_id",
    "currency",
    "symbol",
    "direction",
    "opened_at_utc",
    "closed_at_utc",
    "entry_price",
    "exit_price",
    "position_size",
    "contract_size",
    "stop_loss",
    "take_profit",
    "commission",
    "swap",
    "account_balance",
    "conversion_rate",
    "gross_pnl",
    "net_pnl",
    "result_percent",
    "risk_amount",
    "risk_percent",
    "reward_amount",
    "risk_reward",
    "r_multiple",
    "duration_minutes",
    "result",
    "strategy",
    "setup",
    "session",
    "emotion",
    "followed_plan",
    "notes",
    "screenshot_count",
] as const;

export function tradesToCsv(trades: readonly Trade[]): string {
    const records = trades.map((trade) =>
        [
            trade.id,
            trade.accountId,
            trade.accountCurrency,
            trade.symbol,
            trade.direction,
            new Date(trade.openedAt).toISOString(),
            new Date(trade.closedAt).toISOString(),
            trade.entryPrice,
            trade.exitPrice,
            trade.positionSize,
            trade.contractSize,
            trade.stopLoss,
            trade.takeProfit,
            trade.commission,
            trade.swap,
            trade.accountBalance,
            trade.conversionRate,
            trade.grossPnl,
            trade.netPnl,
            trade.resultPercent,
            trade.riskAmount,
            trade.riskPercent,
            trade.rewardAmount,
            trade.riskReward,
            trade.rMultiple,
            trade.durationMinutes,
            trade.result,
            trade.strategy,
            trade.setup,
            trade.session,
            trade.emotion,
            trade.followedPlan,
            trade.notes,
            trade.screenshots.length,
        ]
            .map(csvCell)
            .join(","),
    );
    return "\uFEFF" + [CSV_COLUMNS.join(","), ...records].join("\r\n") + "\r\n";
}
