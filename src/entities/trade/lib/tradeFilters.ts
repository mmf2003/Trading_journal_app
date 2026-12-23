import { format } from "date-fns";

import type { Trade, TradeFilters, TradeSortDirection, TradeSortField } from "../model/types";

export const DEFAULT_TRADE_FILTERS: Readonly<TradeFilters> = {
    search: "",

    direction: "all",

    result: "all",

    strategy: "",

    dateFrom: "",

    dateTo: "",
};

function normalize(value: string): string {
    return value.trim().toLowerCase();
}

export function filterTrades(
    trades: readonly Trade[],
    filters: Readonly<TradeFilters> = DEFAULT_TRADE_FILTERS,
): Trade[] {
    const search = normalize(filters.search);

    const strategy = normalize(filters.strategy);

    return trades.filter((trade) => {
        if (search && !normalize(trade.symbol).includes(search)) {
            return false;
        }

        if (filters.direction !== "all" && trade.direction !== filters.direction) {
            return false;
        }

        if (filters.result !== "all" && trade.result !== filters.result) {
            return false;
        }

        if (strategy && normalize(trade.strategy ?? "") !== strategy) {
            return false;
        }

        if (filters.dateFrom || filters.dateTo) {
            // Use the same local calendar date as Trading History.
            const date = format(new Date(trade.closedAt), "yyyy-MM-dd");

            if (filters.dateFrom && date < filters.dateFrom) {
                return false;
            }

            if (filters.dateTo && date > filters.dateTo) {
                return false;
            }
        }

        return true;
    });
}

export function sortTrades(
    trades: readonly Trade[],

    field: TradeSortField = "closedAt",

    direction: TradeSortDirection = "desc",
): Trade[] {
    const multiplier = direction === "asc" ? 1 : -1;

    return [...trades].sort((left, right) => {
        switch (field) {
            case "symbol":
                return left.symbol.localeCompare(right.symbol) * multiplier;

            case "openedAt":
            case "closedAt":
                return (Date.parse(left[field]) - Date.parse(right[field])) * multiplier;

            case "netPnl": {
                // Different currencies are grouped,
                // not compared as equal units.
                const currencyOrder = left.accountCurrency.localeCompare(right.accountCurrency);

                if (currencyOrder !== 0) {
                    return currencyOrder;
                }

                return (left.netPnl - right.netPnl) * multiplier;
            }

            case "rMultiple":
                // Missing R-multiples remain last
                // in either direction.
                if (left.rMultiple === null) {
                    return right.rMultiple === null ? 0 : 1;
                }

                if (right.rMultiple === null) {
                    return -1;
                }

                return (left.rMultiple - right.rMultiple) * multiplier;

            case "durationMinutes":
                return (left.durationMinutes - right.durationMinutes) * multiplier;
        }
    });
}

export function getTradeStrategies(trades: readonly Trade[]): string[] {
    const strategies = new Map<string, string>();

    for (const trade of trades) {
        const name = trade.strategy?.trim();

        if (name && !strategies.has(normalize(name))) {
            strategies.set(normalize(name), name);
        }
    }

    return [...strategies.values()].sort((left, right) => left.localeCompare(right));
}

export function getFilteredAndSortedTrades(
    trades: readonly Trade[],

    filters: Readonly<TradeFilters> = DEFAULT_TRADE_FILTERS,

    sortField: TradeSortField = "closedAt",

    sortDirection: TradeSortDirection = "desc",
): Trade[] {
    return sortTrades(
        filterTrades(trades, filters),

        sortField,

        sortDirection,
    );
}
