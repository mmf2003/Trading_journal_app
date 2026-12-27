// @vitest-environment jsdom

import { StrictMode } from "react";

import { configureStore } from "@reduxjs/toolkit";

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { Provider } from "react-redux";

import { MemoryRouter } from "react-router-dom";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../../App";

import { createTrade } from "../../entities/trade/lib/createTrade";

import { tradesReducer } from "../../entities/trade/model/tradesSlice";

import { settingsReducer, setCompactMode } from "../../features/settings/model/settingsSlice";

import { STORAGE_KEYS } from "../../shared/storage";

vi.mock("../../shared/config/env", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../shared/config/env")>();

    return {
        ...original,

        env: {
            ...original.env,

            apiMode: "local",

            mockDelay: 1,
        },
    };
});

const symbols = [
    "XAUUSD",
    "EURUSD",
    "BTCUSD",
    "GER40",
    "USDJPY",
    "GBPUSD",
    "AUDUSD",
    "NZDUSD",
    "US30",
    "NAS100",
    "XAGUSD",
    "USDCAD",
];

function makeTrades() {
    return symbols.map((symbol, index) => {
        const direction = index % 2 === 0 ? "long" : "short";

        const multiplier = direction === "long" ? 1 : -1;

        const outcome = index % 3 === 0 ? index + 1 : index % 3 === 1 ? -(index + 1) : 0;

        return createTrade({
            symbol,

            direction,

            entryPrice: 100,

            exitPrice: 100 + multiplier * outcome,

            positionSize: 1,

            contractSize: 1,

            stopLoss: 100 - multiplier * 15,

            takeProfit: 100 + multiplier * 30,

            commission: 0,

            swap: 0,

            accountBalance: 10000,

            conversionRate: 1,

            openedAt: new Date(2026, 11, index + 1, 9).toISOString(),

            closedAt: new Date(2026, 11, index + 1, 10).toISOString(),

            strategy: index % 2 === 0 ? "SMC" : "Breakout",

            accountId: "default-account",

            accountCurrency: "USD",
        });
    });
}

async function setup() {
    const trades = makeTrades();

    localStorage.setItem(
        STORAGE_KEYS.TRADES,

        JSON.stringify(trades),
    );

    const store = configureStore({
        reducer: {
            settings: settingsReducer,

            trades: tradesReducer,
        },
    });

    render(
        <StrictMode>
            <Provider store={store}>
                <MemoryRouter initialEntries={["/trades"]}>
                    <App />
                </MemoryRouter>
            </Provider>
        </StrictMode>,
    );

    await screen.findByRole("table", {
        name: "Trading history",
    });

    return store;
}

function change(label: string, value: string) {
    fireEvent.change(
        screen.getByLabelText(label),

        {
            target: { value },
        },
    );
}

function click(name: string) {
    fireEvent.click(screen.getByRole("button", { name }));
}

function visibleSymbols(): string[] {
    const table = screen.getByRole("table", {
        name: "Trading history",
    });

    return within(table)
        .getAllByRole("row")
        .slice(1)
        .map((row) => within(row).getAllByRole("cell")[0].textContent ?? "");
}

describe("Advanced trading history", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        cleanup();

        localStorage.clear();
    });

    it("applies compact mode without changing page size, order or trade data", async () => {
        const store = await setup();
        const getDensity = () =>
            screen.getByRole("table", { name: "Trading history" }).getAttribute("data-compact");

        const originalSymbols = visibleSymbols();
        const originalTrades = store.getState().trades;
        const scrollRegion = screen.getByRole("region", { name: "Trade table scroll area" });

        expect(scrollRegion.tabIndex).toBe(0);
        expect(getDensity()).toBe("false");

        // StrictMode and lazy routes may schedule a React commit asynchronously.
        // Wait for the rendered table, not a reference to a potentially replaced DOM node.
        await act(async () => {
            store.dispatch(setCompactMode(true));
        });
        await waitFor(() => expect(getDensity()).toBe("true"));

        expect(visibleSymbols()).toEqual(originalSymbols);
        expect(store.getState().trades).toBe(originalTrades);

        await act(async () => {
            store.dispatch(setCompactMode(false));
        });
        await waitFor(() => expect(getDensity()).toBe("false"));

        expect(visibleSymbols()).toEqual(originalSymbols);
        expect(store.getState().trades).toBe(originalTrades);
    });

    it("displays an expanded table and the first ten trades", async () => {
        await setup();

        expect(visibleSymbols()).toHaveLength(10);

        expect(visibleSymbols()[0]).toBe("USDCAD");

        expect(
            screen.getByRole("columnheader", {
                name: "Duration",
            }),
        ).toBeTruthy();

        expect(
            screen.getByRole("columnheader", {
                name: "Strategy",
            }),
        ).toBeTruthy();

        expect(screen.getByRole("columnheader", { name: "Account" })).toBeTruthy();
        expect(screen.getAllByRole("cell", { name: "Default account" })).toHaveLength(10);
        expect(screen.getByText("12 of 12 trades")).toBeTruthy();

        expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    });

    it("searches symbols case-insensitively", async () => {
        await setup();

        change("Search symbol", " xau ");

        expect(visibleSymbols()).toEqual(["XAUUSD"]);

        expect(screen.getByText("1 of 12 trades")).toBeTruthy();
    });

    it("filters by direction", async () => {
        await setup();

        change("Direction", "long");

        expect(visibleSymbols()).toHaveLength(6);

        expect(visibleSymbols()).toContain("XAUUSD");

        expect(visibleSymbols()).not.toContain("EURUSD");

        expect(screen.getByText("6 of 12 trades")).toBeTruthy();
    });

    it("combines result and strategy filters", async () => {
        await setup();

        change("Result", "loss");

        change("Strategy", "Breakout");

        expect(visibleSymbols()).toEqual(["NZDUSD", "EURUSD"]);

        expect(screen.getByText("2 of 12 trades")).toBeTruthy();
    });

    it("filters an inclusive local closing date range", async () => {
        await setup();

        change("Closed from", "2026-12-02");

        change("Closed to", "2026-12-03");

        expect(visibleSymbols()).toEqual(["BTCUSD", "EURUSD"]);
    });

    it("shows an error for a reversed date range", async () => {
        await setup();

        change("Closed from", "2026-12-10");

        change("Closed to", "2026-12-02");

        expect(screen.getByRole("alert").textContent).toBe(
            "Start date must be on or before end date.",
        );

        expect(screen.getByText("No matching trades")).toBeTruthy();
    });

    it("shows an empty filtered state and resets filters", async () => {
        await setup();

        change("Search symbol", "UNKNOWN");

        expect(screen.getByText("No matching trades")).toBeTruthy();

        expect(
            screen.queryByRole("table", {
                name: "Trading history",
            }),
        ).toBeNull();

        click("Reset filters");

        expect(visibleSymbols()).toHaveLength(10);

        expect(screen.getByText("12 of 12 trades")).toBeTruthy();
    });

    it("sorts by net P&L in either direction", async () => {
        await setup();

        change("Sort by", "netPnl");

        expect(visibleSymbols()[0]).toBe("NAS100");

        change("Order", "asc");

        expect(visibleSymbols()[0]).toBe("XAGUSD");
    });

    it("navigates to the next and previous page", async () => {
        await setup();

        expect(
            screen.getByRole<HTMLButtonElement>("button", {
                name: "Previous",
            }).disabled,
        ).toBe(true);

        click("Next");

        expect(visibleSymbols()).toEqual(["EURUSD", "XAUUSD"]);

        expect(screen.getByText("Page 2 of 2")).toBeTruthy();

        expect(
            screen.getByRole<HTMLButtonElement>("button", {
                name: "Next",
            }).disabled,
        ).toBe(true);

        click("Previous");

        expect(visibleSymbols()).toHaveLength(10);

        expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    });

    it("resets pagination when changing page size", async () => {
        await setup();

        click("Next");

        change("Rows per page", "25");

        expect(visibleSymbols()).toHaveLength(12);

        expect(screen.getByText("Page 1 of 1")).toBeTruthy();
    });

    it("resets pagination when changing filters or sorting", async () => {
        await setup();

        click("Next");

        change("Direction", "short");

        expect(visibleSymbols()).toHaveLength(6);

        expect(screen.getByText("Page 1 of 1")).toBeTruthy();

        click("Reset filters");

        click("Next");

        change("Order", "asc");

        expect(screen.getByText("Page 1 of 2")).toBeTruthy();

        expect(visibleSymbols()[0]).toBe("XAUUSD");
    });

    it("does not write to storage or reorder the Redux collection", async () => {
        const store = await setup();

        const before = localStorage.getItem(STORAGE_KEYS.TRADES);

        const beforeIds = [...store.getState().trades.ids];

        change("Sort by", "symbol");

        change("Search symbol", "usd");

        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).toBe(before);

        expect(store.getState().trades.ids).toEqual(beforeIds);
    });
});
