import { describe, expect, it } from "vitest";

import type { CreateTradeInput, Trade, TradeFilters } from "../model/types";

import { createTrade } from "./createTrade";

import {
    DEFAULT_TRADE_FILTERS,
    filterTrades,
    getFilteredAndSortedTrades,
    getTradeStrategies,
    sortTrades,
} from "./tradeFilters";

function localDate(day: number, hour: number, minute = 0): string {
    return new Date(2026, 11, day, hour, minute).toISOString();
}

const baseInput: CreateTradeInput = {
    symbol: "XAUUSD",

    direction: "long",

    entryPrice: 100,
    exitPrice: 120,

    positionSize: 1,
    contractSize: 1,

    stopLoss: 90,
    takeProfit: 130,

    commission: 1,
    swap: 0,

    accountBalance: 10000,
    conversionRate: 1,

    openedAt: localDate(1, 23, 30),
    closedAt: localDate(2, 0, 15),

    strategy: "SMC",

    accountId: "default-account",

    accountCurrency: "USD",
};

function makeTrade(id: string, changes: Partial<CreateTradeInput> = {}): Trade {
    return {
        ...createTrade({
            ...baseInput,
            ...changes,
        }),

        id,
    };
}

const gold = makeTrade("gold");

const eur = makeTrade("eur", {
    symbol: "EURUSD",

    direction: "short",

    exitPrice: 110,

    stopLoss: 110,
    takeProfit: 70,

    openedAt: localDate(2, 9),
    closedAt: localDate(2, 23, 59),

    strategy: "Breakout",
});

const btc = makeTrade("btc", {
    symbol: "BTCUSD",

    exitPrice: 100,

    commission: 0,

    openedAt: localDate(3, 9),
    closedAt: localDate(3, 10),

    strategy: "",
});

const gbp = makeTrade("gbp", {
    symbol: "GBPUSD",

    direction: "short",

    exitPrice: 80,

    stopLoss: 110,
    takeProfit: 70,

    openedAt: localDate(4, 8),
    closedAt: localDate(4, 12),

    strategy: "smc",

    accountCurrency: "EUR",
});

const trades: readonly Trade[] = Object.freeze([gold, eur, btc, gbp]);

function filters(changes: Partial<TradeFilters> = {}): TradeFilters {
    return {
        ...DEFAULT_TRADE_FILTERS,
        ...changes,
    };
}

function ids(items: readonly Trade[]): string[] {
    return items.map((trade) => trade.id);
}

describe("Trade filtering", () => {
    it("returns all trades with default filters", () => {
        const result = filterTrades(trades);

        expect(result).toEqual(trades);

        expect(result).not.toBe(trades);
    });

    it("searches symbols without case or whitespace sensitivity", () => {
        expect(
            ids(
                filterTrades(
                    trades,
                    filters({
                        search: "  xau  ",
                    }),
                ),
            ),
        ).toEqual(["gold"]);
    });

    it("filters short trades", () => {
        expect(
            ids(
                filterTrades(
                    trades,
                    filters({
                        direction: "short",
                    }),
                ),
            ),
        ).toEqual(["eur", "gbp"]);
    });

    it("filters long trades", () => {
        expect(
            ids(
                filterTrades(
                    trades,
                    filters({
                        direction: "long",
                    }),
                ),
            ),
        ).toEqual(["gold", "btc"]);
    });

    it.each([
        ["win", ["gold", "gbp"]],
        ["loss", ["eur"]],
        ["breakeven", ["btc"]],
    ] as const)("filters %s trades", (result, expected) => {
        expect(ids(filterTrades(trades, filters({ result })))).toEqual(expected);
    });

    it("matches strategy names case-insensitively", () => {
        expect(
            ids(
                filterTrades(
                    trades,
                    filters({
                        strategy: " smc ",
                    }),
                ),
            ),
        ).toEqual(["gold", "gbp"]);
    });

    it("filters the full local closing date inclusively", () => {
        const result = filterTrades(
            trades,

            filters({
                dateFrom: "2026-12-02",
                dateTo: "2026-12-02",
            }),
        );

        expect(ids(result)).toEqual(["gold", "eur"]);
    });

    it("supports a start date without an end date", () => {
        expect(
            ids(
                filterTrades(
                    trades,
                    filters({
                        dateFrom: "2026-12-03",
                    }),
                ),
            ),
        ).toEqual(["btc", "gbp"]);
    });

    it("supports an end date without a start date", () => {
        expect(
            ids(
                filterTrades(
                    trades,
                    filters({
                        dateTo: "2026-12-02",
                    }),
                ),
            ),
        ).toEqual(["gold", "eur"]);
    });

    it("returns no matches when the date range is reversed", () => {
        expect(
            filterTrades(
                trades,
                filters({
                    dateFrom: "2026-12-04",
                    dateTo: "2026-12-02",
                }),
            ),
        ).toEqual([]);
    });

    it("applies all filters together", () => {
        const result = filterTrades(
            trades,

            filters({
                search: "usd",

                direction: "short",

                result: "loss",

                strategy: "Breakout",

                dateFrom: "2026-12-02",

                dateTo: "2026-12-03",
            }),
        );

        expect(ids(result)).toEqual(["eur"]);
    });

    it("returns an empty array when no symbols match", () => {
        expect(
            filterTrades(
                trades,
                filters({
                    search: "NAS100",
                }),
            ),
        ).toEqual([]);
    });

    it("supports an empty trading journal", () => {
        expect(filterTrades([])).toEqual([]);
    });
});

describe("Trade sorting", () => {
    it("sorts by closing date descending by default", () => {
        expect(ids(sortTrades(trades))).toEqual(["gbp", "btc", "eur", "gold"]);
    });

    it("sorts by opening date ascending", () => {
        expect(ids(sortTrades(trades, "openedAt", "asc"))).toEqual(["gold", "eur", "btc", "gbp"]);
    });

    it("sorts by symbol ascending", () => {
        expect(ids(sortTrades(trades, "symbol", "asc"))).toEqual(["btc", "eur", "gbp", "gold"]);
    });

    it("sorts net P&L ascending within the same currency", () => {
        expect(ids(sortTrades([gold, eur, btc], "netPnl", "asc"))).toEqual(["eur", "btc", "gold"]);
    });

    it("groups different account currencies before sorting net P&L", () => {
        expect(ids(sortTrades(trades, "netPnl", "desc"))).toEqual(["gbp", "gold", "btc", "eur"]);
    });

    it("sorts by R-multiple ascending with nulls last", () => {
        const missing: Trade = {
            ...gbp,

            rMultiple: null,
        };

        expect(ids(sortTrades([missing, gold, eur, btc], "rMultiple", "asc"))).toEqual([
            "eur",
            "btc",
            "gold",
            "gbp",
        ]);
    });

    it("sorts by R-multiple descending with nulls last", () => {
        const missing: Trade = {
            ...gbp,

            rMultiple: null,
        };

        expect(ids(sortTrades([missing, gold, eur, btc], "rMultiple", "desc"))).toEqual([
            "gold",
            "btc",
            "eur",
            "gbp",
        ]);
    });

    it("preserves order when both R-multiples are null", () => {
        const missingGold: Trade = {
            ...gold,

            rMultiple: null,
        };

        const missingGbp: Trade = {
            ...gbp,

            rMultiple: null,
        };

        expect(ids(sortTrades([missingGbp, missingGold], "rMultiple"))).toEqual(["gbp", "gold"]);
    });

    it("sorts by trade duration ascending", () => {
        expect(ids(sortTrades(trades, "durationMinutes", "asc"))).toEqual([
            "gold",
            "btc",
            "gbp",
            "eur",
        ]);
    });

    it("does not mutate the original Redux collection", () => {
        const before = ids(trades);

        const sorted = sortTrades(trades);

        expect(sorted).not.toBe(trades);

        expect(ids(trades)).toEqual(before);
    });

    it("supports sorting an empty trading journal", () => {
        expect(sortTrades([])).toEqual([]);
    });
});

describe("Trade history helpers", () => {
    it("returns unique non-empty strategies in alphabetical order", () => {
        expect(getTradeStrategies(trades)).toEqual(["Breakout", "SMC"]);
    });

    it("handles trades without strategies", () => {
        expect(
            getTradeStrategies([
                {
                    ...gold,
                    strategy: undefined,
                },
                btc,
            ]),
        ).toEqual([]);
    });

    it("combines filtering and sorting", () => {
        expect(
            ids(
                getFilteredAndSortedTrades(
                    trades,

                    filters({
                        result: "win",
                    }),

                    "symbol",

                    "asc",
                ),
            ),
        ).toEqual(["gbp", "gold"]);
    });
});
