// @vitest-environment jsdom

import { configureStore } from "@reduxjs/toolkit";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../../App";
import { createTrade } from "../../entities/trade/lib/createTrade";
import { tradesReducer } from "../../entities/trade/model/tradesSlice";
import { fetchTrades, removeTrade, editTrade } from "../../entities/trade/model/tradesThunks";
import type { CreateTradeInput, Trade } from "../../entities/trade/model/types";
import { settingsReducer } from "../../features/settings/model/settingsSlice";
import { STORAGE_KEYS } from "../../shared/storage";
import { AnalyticsPage } from "./AnalyticsPage";

vi.mock("../../shared/config/env", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../shared/config/env")>();
    return { ...original, env: { ...original.env, apiMode: "local", mockDelay: 1 } };
});

const base: CreateTradeInput = {
    accountId: "default-account",
    accountCurrency: "USD",
    symbol: "XAUUSD",
    direction: "long",
    entryPrice: 1000,
    exitPrice: 1000,
    positionSize: 1,
    contractSize: 1,
    stopLoss: 990,
    takeProfit: 1020,
    commission: 0,
    swap: 0,
    accountBalance: 10000,
    conversionRate: 1,
    openedAt: new Date(2026, 11, 1, 8).toISOString(),
    closedAt: new Date(2026, 11, 1, 9).toISOString(),
};

const trade = (pnl: number, changes: Partial<CreateTradeInput> = {}) =>
    createTrade({ ...base, exitPrice: base.entryPrice + pnl, ...changes });

function mount(trades?: Trade[], fullApp = false) {
    const store = configureStore({ reducer: { trades: tradesReducer, settings: settingsReducer } });
    if (trades !== undefined) store.dispatch(fetchTrades.fulfilled(trades, "load", undefined));
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={["/analytics"]}>
                {fullApp ? <App /> : <AnalyticsPage />}
            </MemoryRouter>
        </Provider>,
    );
    return store;
}

const table = () => screen.getByRole("table", { name: "Group performance" });
const rows = () => within(table()).getAllByRole("row").slice(1);
const names = () => rows().map((row) => within(row).getByRole("rowheader").textContent);
const btn = (name: string) => screen.getByRole("button", { name });
const card = (name: string) => within(screen.getByRole("article", { name }));
const select = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => localStorage.clear());
afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
});

describe("Advanced analytics page", () => {
    it("loads without showing premature results", () => {
        mount();
        expect(screen.getByRole("status").textContent).toBe("Loading analytics...");
        expect(screen.queryByRole("table")).toBeNull();
    });

    it("displays an initial load failure and retries using persisted trades", async () => {
        const store = mount();
        act(() => {
            store.dispatch(fetchTrades.rejected(null, "load", undefined, "Storage unavailable"));
        });
        expect(screen.getByRole("alert").textContent).toContain("Storage unavailable");
        localStorage.setItem(
            STORAGE_KEYS.TRADES,
            JSON.stringify([trade(25, { strategy: "Retry result" })]),
        );
        fireEvent.click(btn("Retry"));
        expect(await screen.findByRole("table", { name: "Group performance" })).toBeTruthy();
        expect(names()).toEqual(["Retry result"]);
    });

    it("displays an empty journal with no fabricated groups", () => {
        mount([]);
        expect(
            screen.getByText("No closed trades match the selected account and dates."),
        ).toBeTruthy();
        expect(card("Plan compliance").getByText("—")).toBeTruthy();
        expect(screen.queryByRole("table")).toBeNull();
    });

    it("renders real metrics, outcomes and profit/loss chart bars", () => {
        mount([
            trade(100, { strategy: "A" }),
            trade(-20, { strategy: "A" }),
            trade(-50, { strategy: "B" }),
        ]);
        expect(card("Net P&L").getByText("+30.00 USD")).toBeTruthy();
        expect(names()).toEqual(["A", "B"]);
        expect(within(rows()[0]).getByText("1 / 1 / 0")).toBeTruthy();
        expect(within(rows()[0]).getByText("5.00")).toBeTruthy();
        const chart = screen.getByRole("region", { name: "Net P&L by group" });
        expect(within(chart).getByText("+80.00 USD")).toBeTruthy();
        expect(within(chart).getByText("-50.00 USD")).toBeTruthy();
        expect(
            chart.querySelector(".advanced-analytics__bar.is-positive")?.getAttribute("style"),
        ).toContain("width: 50%");
        expect(chart.querySelector(".advanced-analytics__bar.is-negative")).toBeTruthy();
    });

    it("switches all five dimensions and keeps missing values visible", () => {
        mount([
            trade(100, {
                strategy: "SMC",
                setup: "FVG",
                session: "asian",
                emotion: "calm",
                followedPlan: true,
            }),
            trade(-20),
        ]);
        for (const [button, label] of [
            ["Setup", "FVG"],
            ["Session", "Asian"],
            ["Emotion", "Calm"],
            ["Trading plan", "Followed plan"],
            ["Strategy", "SMC"],
        ]) {
            fireEvent.click(btn(button));
            expect(btn(button).getAttribute("aria-pressed")).toBe("true");
            expect(names()).toContain(label);
            expect(names()).toContain("Not recorded");
        }
    });

    it("shows compliance only for explicitly recorded plan decisions", () => {
        mount([trade(20, { followedPlan: true }), trade(-20, { followedPlan: false }), trade(10)]);
        expect(card("Plan compliance").getByText("50.00%")).toBeTruthy();
        expect(
            card("Plan compliance").getByText("1 followed · 1 broke · 1 not recorded"),
        ).toBeTruthy();
        fireEvent.click(btn("Trading plan"));
        expect(names()).toEqual(["Followed plan", "Not recorded", "Broke plan"]);
    });

    it("switches account and currency without combining them", () => {
        mount([
            trade(10),
            trade(20, { accountCurrency: "EUR" }),
            trade(-30, { accountId: "other" }),
        ]);
        expect(card("Net P&L").getByText("+10.00 USD")).toBeTruthy();
        select("Account / currency", JSON.stringify(["default-account", "EUR"]));
        expect(card("Net P&L").getByText("+20.00 EUR")).toBeTruthy();
        select("Account / currency", JSON.stringify(["other", "USD"]));
        expect(card("Net P&L").getByText("-30.00 USD")).toBeTruthy();
    });

    it("filters by local close date and resets to all time", () => {
        mount([
            trade(10),
            trade(20, {
                openedAt: new Date(2026, 11, 2, 8).toISOString(),
                closedAt: new Date(2026, 11, 2, 9).toISOString(),
            }),
        ]);
        select("Closed from", "2026-12-02");
        select("Closed to", "2026-12-02");
        expect(card("Net P&L").getByText("+20.00 USD")).toBeTruthy();
        fireEvent.click(btn("All time"));
        expect(card("Net P&L").getByText("+30.00 USD")).toBeTruthy();
    });

    it("does not display misleading totals for an invalid date range", () => {
        mount([trade(10)]);
        select("Closed from", "2026-12-03");
        select("Closed to", "2026-12-01");
        expect(screen.getByRole("alert").textContent).toContain(
            "Start date must not be after end date",
        );
        expect(screen.queryByRole("table")).toBeNull();
        expect(screen.queryByRole("article", { name: "Net P&L" })).toBeNull();
    });

    it("sorts highest and lowest P&L, count, and win rate", () => {
        mount([
            trade(100, { strategy: "A" }),
            trade(-90, { strategy: "A" }),
            trade(20, { strategy: "B" }),
            trade(-50, { strategy: "C" }),
        ]);
        expect(names()).toEqual(["B", "A", "C"]);
        select("Sort by", "pnl-asc");
        expect(names()).toEqual(["C", "A", "B"]);
        select("Sort by", "count");
        expect(names()[0]).toBe("A");
        select("Sort by", "win-rate");
        expect(names()).toEqual(["B", "A", "C"]);
    });

    it("paginates and resets on a different grouping", () => {
        mount(Array.from({ length: 10 }, (_, i) => trade(i + 1, { strategy: `Strategy ${i}` })));
        expect(rows()).toHaveLength(8);
        expect(screen.getByText("Groups 1–8 of 10")).toBeTruthy();
        fireEvent.click(btn("Next"));
        expect(rows()).toHaveLength(2);
        expect(btn("Next")).toHaveProperty("disabled", true);
        fireEvent.click(btn("Previous"));
        expect(rows()).toHaveLength(8);
        fireEvent.click(btn("Next"));
        fireEvent.click(btn("Session"));
        expect(names()).toEqual(["Not recorded"]);
    });

    it("updates after a Redux edit and deletion", () => {
        const original = trade(10, { strategy: "Old" });
        const store = mount([original]);
        const updated = { ...trade(20, { strategy: "New" }), id: original.id };
        act(() => {
            store.dispatch(
                editTrade.fulfilled(updated, "edit", {
                    id: original.id,
                    changes: { strategy: "New" },
                }),
            );
        });
        expect(names()).toEqual(["New"]);
        act(() => {
            store.dispatch(removeTrade.fulfilled(original.id, "remove", original.id));
        });
        expect(screen.queryByRole("table")).toBeNull();
    });

    it("keeps the selected account after its last trade is deleted", () => {
        const eur = trade(20, { accountCurrency: "EUR" });
        const store = mount([trade(10), eur]);
        select("Account / currency", JSON.stringify(["default-account", "EUR"]));
        act(() => {
            store.dispatch(removeTrade.fulfilled(eur.id, "remove", eur.id));
        });
        expect(card("Net P&L").getByText("0.00 EUR")).toBeTruthy();
        expect(screen.queryByRole("table")).toBeNull();
    });

    it("keeps the last loaded values during refresh and on failure", () => {
        const store = mount([trade(50)]);
        act(() => {
            store.dispatch(fetchTrades.pending("refresh", undefined));
        });
        expect(screen.getByRole("status").textContent).toBe("Updating analytics...");
        expect(card("Net P&L").getByText("+50.00 USD")).toBeTruthy();
        act(() => {
            store.dispatch(fetchTrades.rejected(null, "refresh", undefined, "Offline"));
        });
        expect(screen.getByRole("alert").textContent).toContain("Last available results");
        expect(card("Net P&L").getByText("+50.00 USD")).toBeTruthy();
        expect(btn("Refresh trades")).toBeTruthy();
    });

    it("loads real persisted trades through the analytics route", async () => {
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([trade(50, { strategy: "SMC" })]));
        mount(undefined, true);
        expect(await screen.findByRole("table", { name: "Group performance" })).toBeTruthy();
        expect(names()).toEqual(["SMC"]);
    });
});
