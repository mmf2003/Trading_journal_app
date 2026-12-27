import { configureStore } from "@reduxjs/toolkit";
import { describe, expect, it } from "vitest";

import { journalRestored } from "../../../features/data-management/model/journalRestored";
import {
    setCurrency,
    setDateFormat,
    settingsReducer,
} from "../../../features/settings/model/settingsSlice";
import { createTrade } from "../../trade/lib/createTrade";
import { tradesReducer } from "../../trade/model/tradesSlice";
import { addTrade, editTrade, fetchTrades, removeTrade } from "../../trade/model/tradesThunks";
import type { CreateTradeInput, Trade } from "../../trade/model/types";
import { calculateDrawdown } from "../lib/calculateDrawdown";
import { calculateEquityCurve } from "../lib/calculateEquityCurve";
import { calculatePerformanceCharts } from "../lib/calculatePerformanceCharts";
import { calculateTradeAnalytics } from "../lib/calculateTradeAnalytics";
import { selectDrawdown, selectEquityCurve, selectPerformanceCharts } from "./dashboardSelectors";
import { selectScopedTrades, selectTradeAnalytics } from "./selectors";

const scope = { accountId: "default-account", accountCurrency: "USD" };
const base: CreateTradeInput = {
    ...scope,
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
const makeTrade = (changes: Partial<CreateTradeInput> = {}) => createTrade({ ...base, ...changes });
const makeStore = (trades: Trade[] = []) => {
    const store = configureStore({ reducer: { trades: tradesReducer, settings: settingsReducer } });
    store.dispatch(fetchTrades.fulfilled(trades, "load", undefined));
    return store;
};
type State = ReturnType<ReturnType<typeof makeStore>["getState"]>;

function read(state: State, accountId = scope.accountId, currency = scope.accountCurrency) {
    return {
        scoped: selectScopedTrades(state, accountId, currency),
        analytics: selectTradeAnalytics(state, accountId, currency),
        equity: selectEquityCurve(state, accountId, currency),
        drawdown: selectDrawdown(state, accountId, currency),
        charts: selectPerformanceCharts(state, accountId, currency),
    };
}

describe("Shared dashboard selector cache", () => {
    it("sorts the scoped list once and calculates equity once for the entire dashboard", () => {
        const store = makeStore([makeTrade(), makeTrade({ exitPrice: 970 })]);
        const beforeScope = selectScopedTrades.recomputations();
        const beforeEquity = selectEquityCurve.recomputations();
        const result = read(store.getState());
        expect(result.analytics.netPnl).toBe(20);
        expect(result.equity.cumulativePnl).toBe(20);
        expect(result.charts.totalTrades).toBe(2);
        expect(selectScopedTrades.recomputations() - beforeScope).toBe(1);
        expect(selectEquityCurve.recomputations() - beforeEquity).toBe(1);
    });

    it("matches the original public calculation functions, including order ties", () => {
        const usd = makeTrade();
        const loss = { ...makeTrade({ exitPrice: 970 }), id: "a-tie" };
        const later = makeTrade({
            openedAt: "2026-12-01T10:00:00.000Z",
            closedAt: "2026-12-01T11:00:00.000Z",
            exitPrice: 1100,
        });
        const eur = makeTrade({ accountCurrency: "EUR", exitPrice: 2000 });
        const trades = [later, eur, { ...usd, id: "b-tie" }, loss];
        const store = makeStore(trades);
        const result = read(store.getState());
        expect(result.scoped.map((item) => item.id)).toEqual(["a-tie", "b-tie", later.id]);
        expect(result.analytics).toEqual(calculateTradeAnalytics(trades, scope));
        expect(result.equity).toEqual(calculateEquityCurve(trades, scope));
        expect(result.drawdown).toEqual(calculateDrawdown(calculateEquityCurve(trades, scope)));
        expect(result.charts).toEqual(calculatePerformanceCharts(trades, scope));
        expect(trades[0]).toBe(later);
    });

    it("maintains identical cached references after unrelated settings and request statuses", () => {
        const store = makeStore([makeTrade()]);
        const first = read(store.getState());
        store.dispatch(setDateFormat("YYYY-MM-DD"));
        store.dispatch(setCurrency("EUR"));
        store.dispatch(fetchTrades.pending("refresh", undefined));
        store.dispatch(fetchTrades.rejected(null, "refresh", undefined, "Offline"));
        const second = read(store.getState());
        for (const key of Object.keys(first) as (keyof typeof first)[]) {
            expect(second[key]).toBe(first[key]);
        }
    });

    it("keeps distinct cached scopes and reuses the first one when switching back", () => {
        const store = makeStore([
            makeTrade(),
            makeTrade({ accountCurrency: "EUR", exitPrice: 1100 }),
            makeTrade({ accountId: "other", exitPrice: 970 }),
        ]);
        const first = read(store.getState());
        const eur = read(store.getState(), scope.accountId, "EUR");
        const other = read(store.getState(), "other", "USD");
        const again = read(store.getState());
        expect(eur.equity.cumulativePnl).toBe(100);
        expect(other.equity.cumulativePnl).toBe(-30);
        expect(again.scoped).toBe(first.scoped);
        expect(again.drawdown).toBe(first.drawdown);
        expect(again.charts).toBe(first.charts);
    });

    it("recomputes on create, edit, delete and journal restore", () => {
        const original = makeTrade();
        const store = makeStore([original]);
        const first = read(store.getState());
        const addedInput = { ...base, exitPrice: 980 };
        const added = createTrade(addedInput);
        store.dispatch(addTrade.fulfilled(added, "add", addedInput));
        const second = read(store.getState());
        expect(second.scoped).not.toBe(first.scoped);
        expect(second.analytics.netPnl).toBe(30);
        expect(second.equity.cumulativePnl).toBe(30);
        expect(second.charts.totalTrades).toBe(2);
        const edited = { ...makeTrade({ exitPrice: 1100 }), id: original.id };
        store.dispatch(
            editTrade.fulfilled(edited, "edit", { id: original.id, changes: { exitPrice: 1100 } }),
        );
        expect(read(store.getState()).equity.cumulativePnl).toBe(80);
        store.dispatch(removeTrade.fulfilled(added.id, "delete", added.id));
        expect(read(store.getState()).drawdown.maxDrawdown).toBe(0);
        store.dispatch(
            journalRestored({
                trades: [makeTrade({ exitPrice: 950 })],
                strategies: [],
                settings: null,
            }),
        );
        const restored = read(store.getState());
        expect(restored.analytics.netPnl).toBe(-50);
        expect(restored.drawdown.maxDrawdown).toBe(50);
        expect(restored.charts.totalTrades).toBe(1);
    });

    it("handles empty scopes without fabricated chart data", () => {
        const store = makeStore([makeTrade()]);
        const result = read(store.getState(), "unknown", "USD");
        expect(result.scoped).toEqual([]);
        expect(result.equity.points).toEqual([]);
        expect(result.drawdown.maxDrawdown).toBeNull();
        expect(result.charts.totalTrades).toBe(0);
        expect(result.analytics.winRate).toBeNull();
    });

    it("keeps every point and computes each scope only once for a larger journal", () => {
        const trades = Array.from({ length: 1500 }, (_, index) =>
            makeTrade({
                accountCurrency: index % 3 === 0 ? "EUR" : "USD",
                exitPrice: 1001,
            }),
        );
        const store = makeStore(trades);
        const before = selectScopedTrades.recomputations();
        const result = read(store.getState());
        expect(result.analytics.totalTrades).toBe(1000);
        expect(result.equity.points).toHaveLength(1001);
        expect(result.drawdown.points).toHaveLength(1001);
        expect(result.charts.totalTrades).toBe(1000);
        expect(result.analytics.netPnl).toBe(1000);
        expect(selectScopedTrades.recomputations() - before).toBe(1);
    });
});
