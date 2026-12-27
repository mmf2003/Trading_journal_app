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

vi.mock("recharts", async (importOriginal) => {
    const actual = await importOriginal<typeof import("recharts")>();
    return {
        ...actual,
        ResponsiveContainer: ({ children }: { children: ReactNode }) => (
            <actual.ResponsiveContainer width={600} height={260}>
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

function input(
    pnl: number,
    day: number,
    changes: Partial<CreateTradeInput> = {},
): CreateTradeInput {
    const date = `2026-12-${String(day).padStart(2, "0")}`;
    return {
        ...base,
        exitPrice: base.entryPrice + pnl,
        openedAt: `${date}T08:00:00.000Z`,
        closedAt: `${date}T09:00:00.000Z`,
        ...changes,
    };
}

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
    await screen.findByRole("region", { name: "Drawdown analytics" });
    return store;
}

const region = () => screen.getByRole("region", { name: "Drawdown analytics" });
const chart = () => within(region());

afterEach(cleanup);

describe("Dashboard drawdown analytics", () => {
    it("shows empty state with unavailable metrics", async () => {
        await mount([]);
        expect(chart().getByText("Add a completed trade to calculate drawdown.")).toBeTruthy();
        expect(chart().getAllByText("—")).toHaveLength(6);
        expect(chart().queryByRole("group", { name: "Drawdown units" })).toBeNull();
    });

    it("renders the peak, current and maximum drawdown, and recovery factor", async () => {
        await mount([
            createTrade(input(100, 1)),
            createTrade(input(-50, 2)),
            createTrade(input(200, 3)),
        ]);
        expect(chart().getByText("10,250.00 USD")).toBeTruthy();
        expect(chart().getByText("0.00 USD")).toBeTruthy();
        expect(chart().getByText("50.00 USD")).toBeTruthy();
        expect(chart().getByText("0.50%")).toBeTruthy();
        expect(chart().getByText("5.00")).toBeTruthy();
    });

    it("renders a real Recharts area and switches between currency and percentages", async () => {
        await mount([createTrade(input(-50, 1))]);
        expect(region().querySelector(".recharts-area-area")?.getAttribute("d")).toMatch(/^M/);
        const button = chart().getByRole("button", { name: "%" });
        fireEvent.click(button);
        expect(button.getAttribute("aria-pressed")).toBe("true");
        expect(chart().getByLabelText("Drawdown in percent")).toBeTruthy();
        fireEvent.click(chart().getByRole("button", { name: "USD" }));
        expect(chart().getByLabelText("Drawdown in USD")).toBeTruthy();
    });

    it("disables percentage mode for a nonpositive high-water mark", async () => {
        await mount([createTrade(input(-50, 1, { accountBalance: 0 }))]);
        expect(chart().getByRole<HTMLButtonElement>("button", { name: "%" }).disabled).toBe(true);
        expect(chart().getByLabelText("Drawdown in USD")).toBeTruthy();
    });

    it("switches accounts and currencies without mixing results or keeping invalid percentage mode", async () => {
        await mount([
            createTrade(input(-50, 1)),
            createTrade(input(-25, 1, { accountCurrency: "EUR", accountBalance: 0 })),
        ]);
        fireEvent.click(chart().getByRole("button", { name: "%" }));
        fireEvent.change(screen.getByLabelText("Account / currency"), {
            target: { value: JSON.stringify(["default-account", "EUR"]) },
        });
        expect(chart().getAllByText("25.00 EUR")).toHaveLength(2);
        expect(chart().getByLabelText("Drawdown in EUR")).toBeTruthy();
        expect(chart().getByRole<HTMLButtonElement>("button", { name: "%" }).disabled).toBe(true);
    });

    it("updates peak and drawdown after add, edit and delete", async () => {
        const first = createTrade(input(100, 1));
        const store = await mount([first]);
        const lossInput = input(-50, 2);
        const loss = createTrade(lossInput);
        act(() => {
            store.dispatch(addTrade.fulfilled(loss, "add", lossInput));
        });
        expect(chart().getAllByText("50.00 USD")).toHaveLength(2);

        const updated = { ...createTrade(input(20, 2)), id: loss.id };
        act(() => {
            store.dispatch(
                editTrade.fulfilled(updated, "edit", { id: loss.id, changes: { exitPrice: 1020 } }),
            );
        });
        expect(chart().getByText("10,120.00 USD")).toBeTruthy();
        expect(chart().getAllByText("0.00 USD")).toHaveLength(2);

        act(() => {
            store.dispatch(removeTrade.fulfilled(updated.id, "remove", updated.id));
        });
        expect(chart().getByText("10,100.00 USD")).toBeTruthy();

        act(() => {
            store.dispatch(removeTrade.fulfilled(first.id, "remove-last", first.id));
        });
        expect(chart().getByText("Add a completed trade to calculate drawdown.")).toBeTruthy();
    });
});
