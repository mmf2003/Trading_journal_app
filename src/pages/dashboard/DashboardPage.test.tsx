// @vitest-environment jsdom

import { StrictMode } from "react";
import { configureStore } from "@reduxjs/toolkit";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../../App";
import { createTrade } from "../../entities/trade/lib/createTrade";
import { tradesReducer } from "../../entities/trade/model/tradesSlice";
import {
    addTrade,
    editTrade,
    fetchTrades,
    removeTrade,
} from "../../entities/trade/model/tradesThunks";
import type { CreateTradeInput, Trade } from "../../entities/trade/model/types";
import { settingsReducer, setCurrency } from "../../features/settings/model/settingsSlice";
import type { Currency } from "../../features/settings/model/types";
import { STORAGE_KEYS } from "../../shared/storage";
import { DashboardPage } from "./DashboardPage";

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
    openedAt: "2026-12-01T08:00:00.000Z",
    closedAt: "2026-12-01T09:00:00.000Z",
};

function makeTrade(pnl: number, changes: Partial<CreateTradeInput> = {}) {
    return createTrade({ ...base, exitPrice: base.entryPrice + pnl, ...changes });
}

function makeStore(trades?: Trade[], currency: Currency = "USD") {
    const store = configureStore({ reducer: { trades: tradesReducer, settings: settingsReducer } });
    store.dispatch(setCurrency(currency));
    if (trades !== undefined) store.dispatch(fetchTrades.fulfilled(trades, "load", undefined));
    return store;
}

function mount(store: ReturnType<typeof makeStore>, fullApp = false) {
    render(
        <StrictMode>
            <Provider store={store}>
                <MemoryRouter initialEntries={["/dashboard"]}>
                    {fullApp ? <App /> : <DashboardPage />}
                </MemoryRouter>
            </Provider>
        </StrictMode>,
    );
}

function card(title: string) {
    return within(screen.getByRole("article", { name: title }));
}

function selectScope(accountId: string, accountCurrency: string) {
    fireEvent.change(screen.getByLabelText("Account / currency"), {
        target: { value: JSON.stringify([accountId, accountCurrency]) },
    });
}

beforeEach(() => localStorage.clear());
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("Dashboard performance metrics", () => {
    it("shows a loading state before trades are loaded, not fake KPI values", () => {
        mount(makeStore());
        expect(screen.getByRole("status").textContent).toBe("Loading trading performance...");
        expect(screen.queryAllByRole("article")).toHaveLength(0);
    });

    it("shows a load error and successfully retries through the local API", async () => {
        const store = makeStore();
        store.dispatch(fetchTrades.rejected(null, "load", undefined, "Unable to load trades"));
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([makeTrade(50)]));
        mount(store);
        expect(screen.getByRole("alert").textContent).toContain("Unable to load trades");
        expect(screen.queryAllByRole("article")).toHaveLength(0);
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        const pnl = await screen.findByRole("article", { name: "Net P&L" });
        expect(within(pnl).getByText("+50.00 USD")).toBeTruthy();
        await screen.findByRole("region", { name: "Performance charts" });
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("shows zero totals and unavailable rates for an empty journal", () => {
        mount(makeStore([]));
        expect(screen.getByText("No closed trades for this account")).toBeTruthy();
        expect(card("Net P&L").getByText("0.00 USD")).toBeTruthy();
        expect(card("Total Trades").getByText("0")).toBeTruthy();
        expect(card("Win Rate").getByText("—")).toBeTruthy();
        expect(card("Profit Factor").getByText("—")).toBeTruthy();
        expect(card("Average R-Multiple").getByText("—")).toBeTruthy();
    });

    it("renders the real metrics for a mixed journal", () => {
        mount(makeStore([150, -50, 100, -100, 0].map((pnl) => makeTrade(pnl))));
        expect(screen.getAllByRole("article")).toHaveLength(9);
        expect(card("Net P&L").getByText("+100.00 USD")).toBeTruthy();
        expect(card("Win Rate").getByText("40.00%")).toBeTruthy();
        expect(card("Profit Factor").getByText("1.67")).toBeTruthy();
        expect(card("Total Trades").getByText("5")).toBeTruthy();
        expect(card("Total Trades").getByText("2 wins · 2 losses · 1 breakeven")).toBeTruthy();
        expect(card("Expectancy").getByText("+20.00 USD")).toBeTruthy();
        expect(card("Average R-Multiple").getByText("+2.00 R")).toBeTruthy();
        expect(card("Average Risk/Reward").getByText("1:2.00")).toBeTruthy();
        expect(card("Average Win").getByText("+125.00 USD")).toBeTruthy();
        expect(card("Average Loss").getByText("-75.00 USD")).toBeTruthy();
    });

    it("switches between currencies and account IDs without mixing results", () => {
        mount(
            makeStore([
                makeTrade(100),
                makeTrade(200, { accountCurrency: "EUR" }),
                makeTrade(-30, { accountId: "another-account" }),
            ]),
        );
        expect(card("Net P&L").getByText("+100.00 USD")).toBeTruthy();
        selectScope("default-account", "EUR");
        expect(card("Net P&L").getByText("+200.00 EUR")).toBeTruthy();
        selectScope("another-account", "USD");
        expect(card("Net P&L").getByText("-30.00 USD")).toBeTruthy();
        expect(card("Total Trades").getByText("1")).toBeTruthy();
    });

    it("prefers the default account with the settings currency", () => {
        mount(
            makeStore(
                [
                    makeTrade(100),
                    makeTrade(200, { accountCurrency: "EUR" }),
                    makeTrade(300, { accountId: "account-a", accountCurrency: "EUR" }),
                ],
                "EUR",
            ),
        );
        expect(card("Net P&L").getByText("+200.00 EUR")).toBeTruthy();
        expect(screen.getByLabelText<HTMLSelectElement>("Account / currency").value).toBe(
            JSON.stringify(["default-account", "EUR"]),
        );
    });

    it("uses an existing account if the default currency has no trades", () => {
        mount(makeStore([makeTrade(200, { accountCurrency: "EUR" })], "GBP"));
        expect(card("Net P&L").getByText("+200.00 EUR")).toBeTruthy();
        expect(screen.queryByText("No closed trades for this account")).toBeNull();
    });

    it("updates the metrics on add, edit and remove Redux actions", () => {
        const original = makeTrade(50);
        const store = makeStore([original]);
        mount(store);
        const second = makeTrade(-20);
        act(() => {
            store.dispatch(addTrade.fulfilled(second, "add", { ...base, exitPrice: 980 }));
        });
        expect(card("Net P&L").getByText("+30.00 USD")).toBeTruthy();
        const updated = { ...makeTrade(80), id: original.id };
        act(() => {
            store.dispatch(
                editTrade.fulfilled(updated, "edit", {
                    id: original.id,
                    changes: { exitPrice: 1080 },
                }),
            );
        });
        expect(card("Net P&L").getByText("+60.00 USD")).toBeTruthy();
        act(() => {
            store.dispatch(removeTrade.fulfilled(second.id, "remove", second.id));
        });
        expect(card("Net P&L").getByText("+80.00 USD")).toBeTruthy();
        expect(card("Total Trades").getByText("1")).toBeTruthy();
    });

    it("keeps an explicitly selected account visible when its last trade is deleted", () => {
        const eur = makeTrade(200, { accountCurrency: "EUR" });
        const store = makeStore([makeTrade(100), eur]);
        mount(store);
        selectScope("default-account", "EUR");
        act(() => {
            store.dispatch(removeTrade.fulfilled(eur.id, "remove", eur.id));
        });
        expect(card("Net P&L").getByText("0.00 EUR")).toBeTruthy();
        expect(screen.getByText("No closed trades for this account")).toBeTruthy();
        selectScope("default-account", "USD");
        expect(card("Net P&L").getByText("+100.00 USD")).toBeTruthy();
    });

    it("retains loaded metrics while a refresh is pending", async () => {
        const trade = makeTrade(50);
        const store = makeStore([trade]);
        mount(store);
        await screen.findByRole("region", { name: "Performance charts" });
        act(() => {
            store.dispatch(fetchTrades.pending("reload", undefined));
        });
        expect(screen.getByRole("status").textContent).toBe("Updating trading performance...");
        expect(card("Net P&L").getByText("+50.00 USD")).toBeTruthy();
        act(() => {
            store.dispatch(fetchTrades.fulfilled([makeTrade(100)], "reload", undefined));
        });
        expect(screen.queryByRole("status")).toBeNull();
        expect(card("Net P&L").getByText("+100.00 USD")).toBeTruthy();
    });

    it("keeps the last loaded metrics visible on a refresh error", () => {
        const store = makeStore([makeTrade(50)]);
        mount(store);
        act(() => {
            store.dispatch(fetchTrades.rejected(null, "reload", undefined, "Storage unavailable"));
        });
        expect(screen.getByRole("alert").textContent).toContain("Last available results");
        expect(screen.getByRole("alert").textContent).toContain("Storage unavailable");
        expect(card("Net P&L").getByText("+50.00 USD")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Refresh trades" })).toBeTruthy();
    });

    it("loads persisted trades when opening the real dashboard route", async () => {
        localStorage.setItem(
            STORAGE_KEYS.TRADES,
            JSON.stringify([makeTrade(50, { commission: 5, swap: -1 })]),
        );
        mount(makeStore(), true);
        const pnl = await screen.findByRole("article", { name: "Net P&L" });
        expect(within(pnl).getByText("+44.00 USD")).toBeTruthy();
        expect(card("Profit Factor").getByText("∞")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Add trade" }).getAttribute("href")).toBe(
            "/trades/new",
        );
    });
});
