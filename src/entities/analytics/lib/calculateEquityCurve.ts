import type { Trade } from "../../trade/model/types";
import type { AnalyticsScope } from "../model/types";
import { getScopedTrades } from "./calculateTradeAnalytics";

export type EquityPoint = {
    index: number;
    closedAt: string | null;
    symbol: string | null;
    netPnl: number;
    cumulativePnl: number;
    equity: number;
};

export type EquityCurve = {
    startingBalance: number | null;
    currentEquity: number | null;
    cumulativePnl: number;
    points: EquityPoint[];
};

function round(value: number): number {
    const rounded = Number(value.toFixed(2));
    return rounded === 0 ? 0 : rounded;
}

export function calculateEquityCurve(trades: readonly Trade[], scope: AnalyticsScope): EquityCurve {
    return calculateScopedEquityCurve(getScopedTrades(trades, scope));
}

/** Expects trades already scoped and ordered by close time, open time and ID. */
export function calculateScopedEquityCurve(scoped: readonly Trade[]): EquityCurve {
    if (scoped.length === 0) {
        return {
            startingBalance: null,
            currentEquity: null,
            cumulativePnl: 0,
            points: [],
        };
    }

    // Start from the earliest opened trade's recorded account balance.
    // getScopedTrades sorts by closing time, then opening time and ID.
    const firstOpened = scoped.reduce((first, trade) =>
        Date.parse(trade.openedAt) < Date.parse(first.openedAt) ? trade : first,
    );
    const startingBalance = round(firstOpened.accountBalance);

    let cumulativePnl = 0;
    const points: EquityPoint[] = [
        {
            index: 0,
            closedAt: null,
            symbol: null,
            netPnl: 0,
            cumulativePnl: 0,
            equity: startingBalance,
        },
    ];

    for (const trade of scoped) {
        cumulativePnl = round(cumulativePnl + trade.netPnl);
        points.push({
            index: points.length,
            closedAt: trade.closedAt,
            symbol: trade.symbol,
            netPnl: trade.netPnl,
            cumulativePnl,
            equity: round(startingBalance + cumulativePnl),
        });
    }

    return {
        startingBalance,
        currentEquity: points[points.length - 1].equity,
        cumulativePnl,
        points,
    };
}
