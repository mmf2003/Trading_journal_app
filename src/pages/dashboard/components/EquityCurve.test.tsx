// @vitest-environment jsdom

import type { ReactNode } from "react";
import { configureStore } from "@reduxjs/toolkit";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createTrade } from "../../../entities/trade/lib/createTrade";
import { tradesReducer } from "../../../entities/trade/model/tradesSlice";
import {
    addTrade,
    editTrade,
    fetchTrades,
    removeTrade,
} from "../../../entities/trade/model/tradesThunks";
import type { CreateTradeInput, Trade } from "../../../entities/trade/model/types";
import { settingsReducer } from "../../../features/settings/model/settingsSlice";
import { DashboardPage } from "../DashboardPage";

// jsdom cannot measure percentage-sized containers; only fix the chart size.
vi.mock("recharts", async (importOriginal) => {
    const actual = await importOriginal<typeof import("recharts")>();
    return {
        ...actual,
        ResponsiveContainer: ({ children }: { children: ReactNode }) => (
            <actual.ResponsiveContainer width={600} height={280}>
                {children}
            </actual.ResponsiveContainer>
        ),
    };
});

const base: CreateTradeInput = {
    accountId: "default-account",
    accountCurrency: "USD",
    symbol: "XAUUSD",
    direction: "long",
    entryPrice: 1000,
    exitPrice: 1100,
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

async function mount(trades: Trade[]) {
    const store = configureStore({
        reducer: { trades: tradesReducer, settings: settingsReducer },
    });
    store.dispatch(fetchTrades.fulfilled(trades, "load", undefined));

    render(
        <Provider store={store}>
            <MemoryRouter>
                <DashboardPage />
            </MemoryRouter>
        </Provider>,
    );
    await screen.findByRole("region", { name: "Equity curve" });
    return store;
}

const curve = () => within(screen.getByRole("region", { name: "Equity curve" }));

afterEach(cleanup);

describe("Dashboard equity curve", () => {
    it("shows the empty state without inventing a starting balance", async () => {
        await mount([]);
        expect(curve().getByText("Add a completed trade to build your equity curve.")).toBeTruthy();
        expect(curve().getAllByText("—")).toHaveLength(2);
    });

    it("shows the starting balance, current equity and cumulative net P&L", async () => {
        await mount([createTrade({ ...base, commission: 5, swap: -2 })]);
        expect(curve().getByText("10,000.00 USD")).toBeTruthy();
        expect(curve().getByText("10,093.00 USD")).toBeTruthy();
        expect(curve().getByText("+93.00 USD")).toBeTruthy();
    });

    it("renders a real Recharts line for completed trades", async () => {
        await mount([createTrade(base)]);
        const region = screen.getByRole("region", { name: "Equity curve" });
        expect(region.querySelector("svg.recharts-surface")).toBeTruthy();
        expect(region.querySelector(".recharts-line-curve")?.getAttribute("d")).toMatch(/^M/);
    });

    it("switches equity with the dashboard account and currency selector", async () => {
        await mount([
            createTrade(base),
            createTrade({ ...base, accountCurrency: "EUR", accountBalance: 5000, exitPrice: 950 }),
        ]);
        expect(curve().getByText("10,100.00 USD")).toBeTruthy();
        fireEvent.change(screen.getByLabelText("Account / currency"), {
            target: { value: JSON.stringify(["default-account", "EUR"]) },
        });
        expect(curve().getByText("4,950.00 EUR")).toBeTruthy();
        expect(curve().getByText("-50.00 EUR")).toBeTruthy();
    });

    it("updates on add, edit and delete", async () => {
        const original = createTrade(base);
        const store = await mount([original]);
        const input = {
            ...base,
            exitPrice: 950,
            openedAt: "2026-12-02T08:00:00.000Z",
            closedAt: "2026-12-02T09:00:00.000Z",
        };
        const second = createTrade(input);
        act(() => {
            store.dispatch(addTrade.fulfilled(second, "add", input));
        });
        expect(curve().getByText("10,050.00 USD")).toBeTruthy();

        const updated = { ...createTrade({ ...base, exitPrice: 1200 }), id: original.id };
        act(() => {
            store.dispatch(
                editTrade.fulfilled(updated, "edit", {
                    id: original.id,
                    changes: { exitPrice: 1200 },
                }),
            );
        });
        expect(curve().getByText("10,150.00 USD")).toBeTruthy();

        act(() => {
            store.dispatch(removeTrade.fulfilled(second.id, "remove", second.id));
        });
        expect(curve().getByText("10,200.00 USD")).toBeTruthy();

        act(() => {
            store.dispatch(removeTrade.fulfilled(original.id, "remove-last", original.id));
        });
        expect(curve().getAllByText("—")).toHaveLength(2);
    });
});
