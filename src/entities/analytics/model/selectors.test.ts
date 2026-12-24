import { configureStore } from "@reduxjs/toolkit";
import { describe, expect, it } from "vitest";

import { createTrade } from "../../trade/lib/createTrade";
import { tradesReducer } from "../../trade/model/tradesSlice";
import { addTrade, editTrade, fetchTrades, removeTrade } from "../../trade/model/tradesThunks";
import type { CreateTradeInput, Trade } from "../../trade/model/types";
import { settingsReducer, setCurrency } from "../../../features/settings/model/settingsSlice";
import { selectAnalyticsScopes, selectTradeAnalytics } from "./selectors";

const base: CreateTradeInput = {
    accountId: "default-account",
    accountCurrency: "USD",
    symbol: "XAUUSD",
    direction: "long",
    entryPrice: 1000,
    exitPrice: 1050,
    positionSize: 1,
    contractSize: 1,
    stopLoss: 990,
    takeProfit: 1020,
    commission: 0,
    swap: 0,
    accountBalance: 10000,
    conversionRate: 1,
    openedAt: "2026-12-01T08:00:00.000Z",
    closedAt: "2026-12-01T09:00:00.000Z",
};

function makeStore(trades: Trade[] = []) {
    const store = configureStore({ reducer: { trades: tradesReducer, settings: settingsReducer } });
    store.dispatch(fetchTrades.fulfilled(trades, "load", undefined));
    return store;
}

const stats = (
    store: ReturnType<typeof makeStore>,
    accountCurrency = "USD",
    accountId = "default-account",
) => selectTradeAnalytics(store.getState(), accountId, accountCurrency);

describe("Redux analytics selectors", () => {
    it("derives analytics from loaded trades", () => {
        const store = makeStore([createTrade(base)]);
        expect(stats(store)).toMatchObject({ totalTrades: 1, netPnl: 50, winRate: 100 });
    });

    it("updates analytics when a trade is added", () => {
        const store = makeStore([createTrade(base)]);
        const lossInput = { ...base, exitPrice: 980 };
        store.dispatch(addTrade.fulfilled(createTrade(lossInput), "add", lossInput));
        expect(stats(store)).toMatchObject({
            totalTrades: 2,
            netPnl: 30,
            winRate: 50,
            profitFactor: 2.5,
        });
    });

    it("updates analytics when a trade is edited", () => {
        const original = createTrade(base);
        const store = makeStore([original]);
        const updated = { ...createTrade({ ...base, exitPrice: 980 }), id: original.id };
        store.dispatch(
            editTrade.fulfilled(updated, "edit", { id: original.id, changes: { exitPrice: 980 } }),
        );
        expect(stats(store)).toMatchObject({ totalTrades: 1, netPnl: -20, winRate: 0 });
    });

    it("removes a deleted trade from analytics", () => {
        const trade = createTrade(base);
        const store = makeStore([trade]);
        store.dispatch(removeTrade.fulfilled(trade.id, "remove", trade.id));
        expect(stats(store)).toMatchObject({ totalTrades: 0, netPnl: 0, winRate: null });
        expect(selectAnalyticsScopes(store.getState())).toEqual([]);
    });

    it("memoizes results across repeated reads and unrelated settings changes", () => {
        const store = makeStore([createTrade(base)]);
        const before = stats(store);
        const scopes = selectAnalyticsScopes(store.getState());
        expect(stats(store)).toBe(before);
        store.dispatch(setCurrency("EUR"));
        expect(stats(store)).toBe(before);
        expect(selectAnalyticsScopes(store.getState())).toBe(scopes);
    });

    it("keeps currency and account calculations isolated", () => {
        const store = makeStore([
            createTrade(base),
            createTrade({ ...base, accountCurrency: "EUR", exitPrice: 1100 }),
            createTrade({ ...base, accountId: "other", exitPrice: 980 }),
        ]);
        expect(stats(store).netPnl).toBe(50);
        expect(stats(store, "EUR").netPnl).toBe(100);
        expect(stats(store, "USD", "other").netPnl).toBe(-20);
        expect(selectAnalyticsScopes(store.getState())).toHaveLength(3);
    });

    it("recomputes scopes when records are loaded again", () => {
        const store = makeStore([createTrade(base)]);
        const eur = createTrade({ ...base, accountCurrency: "EUR" });
        store.dispatch(fetchTrades.fulfilled([eur], "reload", undefined));
        expect(selectAnalyticsScopes(store.getState())).toEqual([
            { accountId: "default-account", accountCurrency: "EUR" },
        ]);
        expect(stats(store).totalTrades).toBe(0);
        expect(stats(store, "EUR").totalTrades).toBe(1);
    });
});
