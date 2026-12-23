// @vitest-environment jsdom

import { configureStore } from "@reduxjs/toolkit";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../../App";
import { createTrade } from "../../entities/trade/lib/createTrade";
import { tradesReducer } from "../../entities/trade/model/tradesSlice";
import type { CreateTradeInput } from "../../entities/trade/model/types";
import { settingsReducer } from "../../features/settings/model/settingsSlice";
import { STORAGE_KEYS } from "../../shared/storage";

vi.mock("../../shared/config/env", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../shared/config/env")>();

    return {
        ...original,
        env: { ...original.env, apiMode: "local", mockDelay: 1 },
    };
});

function makeTrade(changes: Partial<CreateTradeInput> = {}) {
    return createTrade({
        symbol: "XAUUSD",
        direction: "long",

        entryPrice: 2650,
        exitPrice: 2665,

        positionSize: 0.1,
        contractSize: 100,

        stopLoss: 2645,
        takeProfit: 2670,

        commission: 5,
        swap: -1,

        accountBalance: 10000,
        conversionRate: 1,

        openedAt: new Date(2026, 11, 1, 9).toISOString(),
        closedAt: new Date(2026, 11, 1, 10).toISOString(),

        strategy: "SMC",
        setup: "Imbalance + FVG",
        session: "london",
        emotion: "calm",
        followedPlan: false,
        notes: "Review the entry timing.",

        accountId: "default-account",
        accountCurrency: "USD",

        ...changes,
    });
}

function mount(path: string) {
    const store = configureStore({
        reducer: {
            settings: settingsReducer,
            trades: tradesReducer,
        },
    });

    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[path]}>
                <App />
            </MemoryRouter>
        </Provider>,
    );

    return store;
}

function seed(trade = makeTrade()) {
    localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([trade]));

    return trade;
}

async function openTrade(changes: Partial<CreateTradeInput> = {}) {
    const trade = seed(makeTrade(changes));

    mount(`/trades/${trade.id}`);

    await screen.findByRole("heading", { name: trade.symbol });

    return trade;
}

describe("Trade details", () => {
    beforeEach(() => localStorage.clear());

    afterEach(() => {
        cleanup();
        localStorage.clear();
    });

    it("loads a trade by id from storage", async () => {
        await openTrade();

        expect(screen.getByText("Long")).toBeTruthy();
        expect(screen.getByText("Win")).toBeTruthy();

        const execution = within(screen.getByRole("region", { name: "Execution" }));

        expect(execution.getByText("2,650")).toBeTruthy();
        expect(execution.getByText("2,665")).toBeTruthy();
        expect(execution.getByText("0.1 lots")).toBeTruthy();
        expect(execution.getByText("1h 0m")).toBeTruthy();
    });

    it("displays stored financial results in the trade currency", async () => {
        await openTrade();

        expect(screen.getByText("+144.00 USD")).toBeTruthy();
        expect(screen.getByText("+150.00 USD")).toBeTruthy();
        expect(screen.getByText("5.00 USD")).toBeTruthy();
        expect(screen.getByText("-1.00 USD")).toBeTruthy();
        expect(screen.getByText("1.44%")).toBeTruthy();
    });

    it("shows planned and realized risk metrics", async () => {
        await openTrade();

        expect(screen.getByText("50.00 USD")).toBeTruthy();
        expect(screen.getByText("200.00 USD")).toBeTruthy();
        expect(screen.getByText("0.50%")).toBeTruthy();
        expect(screen.getByText("1:4.00")).toBeTruthy();
        expect(screen.getByText("2.88 R")).toBeTruthy();
    });

    it("shows strategy, psychology and notes", async () => {
        await openTrade();

        for (const value of [
            "SMC",
            "Imbalance + FVG",
            "London",
            "Calm",
            "No",
            "Review the entry timing.",
        ]) {
            expect(screen.getByText(value)).toBeTruthy();
        }
    });

    it("handles missing optional values and undefined percentage", async () => {
        await openTrade({
            strategy: undefined,
            setup: undefined,
            session: undefined,
            emotion: undefined,
            followedPlan: undefined,
            notes: undefined,
            accountBalance: 0,
        });

        const context = within(
            screen.getByRole("region", {
                name: "Strategy and psychology",
            }),
        );

        expect(context.getAllByText("—")).toHaveLength(5);
        expect(screen.getByText("No notes added.")).toBeTruthy();
        expect(screen.getAllByText("—")).toHaveLength(7);
    });

    it("keeps the original account currency and supports losing trades", async () => {
        await openTrade({
            exitPrice: 2645,
            accountCurrency: "USDT",
        });

        expect(screen.getByText("Loss")).toBeTruthy();
        expect(screen.getByText("-56.00 USDT")).toBeTruthy();
        expect(screen.getByText("-1.12 R")).toBeTruthy();
    });

    it("opens details from history and returns without writing to storage", async () => {
        const trade = seed();

        const before = localStorage.getItem(STORAGE_KEYS.TRADES);

        mount("/trades");

        const link = await screen.findByRole("link", {
            name: "View trade XAUUSD",
        });

        expect(link.getAttribute("href")).toBe(`/trades/${trade.id}`);

        fireEvent.click(link);

        await screen.findByRole("heading", {
            name: "XAUUSD",
        });

        fireEvent.click(
            screen.getByRole("link", {
                name: /Back to trades/,
            }),
        );

        await screen.findByRole("table", {
            name: "Trading history",
        });

        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).toBe(before);
    });

    it("shows not found for an unknown id after loading", async () => {
        seed();

        mount("/trades/unknown");

        expect(screen.getByRole("status").textContent).toBe("Loading trade...");

        expect(
            await screen.findByRole("heading", {
                name: "Trade not found",
            }),
        ).toBeTruthy();

        expect(
            screen.getByRole("link", {
                name: /Back to trades/,
            }),
        ).toBeTruthy();
    });

    it("allows retry after a storage error", async () => {
        const trade = makeTrade();

        localStorage.setItem(STORAGE_KEYS.TRADES, "invalid");

        mount(`/trades/${trade.id}`);

        await screen.findByText("Stored trade data is invalid.");

        seed(trade);

        fireEvent.click(
            screen.getByRole("button", {
                name: "Retry",
            }),
        );

        expect(
            await screen.findByRole("heading", {
                name: "XAUUSD",
            }),
        ).toBeTruthy();
    });
});
