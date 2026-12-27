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
import { PerformanceCharts } from "./PerformanceCharts";

// jsdom cannot measure responsive containers. Keep actual Recharts rendering.
vi.mock("recharts", async (importOriginal) => {
    const actual = await importOriginal<typeof import("recharts")>();
    return {
        ...actual,
        ResponsiveContainer: ({ children }: { children: ReactNode }) => (
            <actual.ResponsiveContainer width={640} height={240}>
                {children}
            </actual.ResponsiveContainer>
        ),
    };
});

const scope = { accountId: "default-account", accountCurrency: "USD" };

const base: CreateTradeInput = {
    ...scope,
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
    openedAt: new Date(2026, 11, 1, 8).toISOString(),
    closedAt: new Date(2026, 11, 1, 9).toISOString(),
};

function input(
    pnl: number,
    date = new Date(2026, 11, 1, 9),
    changes: Partial<CreateTradeInput> = {},
): CreateTradeInput {
    const direction = changes.direction ?? "long";
    return {
        ...base,
        direction,
        exitPrice: 1000 + (direction === "long" ? pnl : -pnl),
        stopLoss: direction === "long" ? 990 : 1010,
        takeProfit: direction === "long" ? 1020 : 980,
        openedAt: new Date(date.getTime() - 3600000).toISOString(),
        closedAt: date.toISOString(),
        ...changes,
    };
}

const trade = (...args: Parameters<typeof input>) => createTrade(input(...args));

function mount(trades: Trade[], dashboard = false) {
    const store = configureStore({ reducer: { trades: tradesReducer, settings: settingsReducer } });
    store.dispatch(fetchTrades.fulfilled(trades, "load", undefined));
    render(
        <Provider store={store}>
            <MemoryRouter>
                {dashboard ? <DashboardPage /> : <PerformanceCharts scope={scope} />}
            </MemoryRouter>
        </Provider>,
    );
    return store;
}

const panel = (name: string) => within(screen.getByRole("region", { name }));
const shown = (name: string) => panel(name).getByLabelText("Shown net P&L");
const chartNames = [
    "Daily P&L",
    "Monthly P&L",
    "Trade Distribution",
    "Long vs Short Performance",
    "Performance by Symbol",
];

afterEach(cleanup);

describe("Performance charts", () => {
    it("shows an empty state without fake charts or outcomes", () => {
        mount([]);
        expect(screen.getByText("Add a completed trade to see performance charts.")).toBeTruthy();
        for (const name of chartNames) expect(screen.queryByRole("region", { name })).toBeNull();
    });

    it("renders all five actual Recharts SVGs on the Dashboard", async () => {
        mount([trade(100), trade(-50, new Date(2026, 11, 2, 9))], true);
        await screen.findByRole("region", { name: "Performance charts" });
        for (const name of chartNames) {
            const section = screen.getByRole("region", { name });
            expect(section.querySelector("svg.recharts-surface")).toBeTruthy();
        }
        expect(
            screen
                .getByRole("region", { name: "Daily P&L" })
                .querySelector(".recharts-bar-rectangle"),
        ).toBeTruthy();
        expect(
            screen
                .getByRole("region", { name: "Trade Distribution" })
                .querySelector(".recharts-pie-sector"),
        ).toBeTruthy();
    });

    it("displays daily and monthly amounts and outcome counts", () => {
        mount([
            trade(100),
            trade(-50, new Date(2026, 11, 2, 9)),
            trade(200, new Date(2026, 11, 3, 9)),
        ]);
        expect(shown("Daily P&L").textContent).toBe("+250.00 USD");
        expect(shown("Monthly P&L").textContent).toBe("+250.00 USD");
        const legend = panel("Trade Distribution").getByRole("list", {
            name: "Trade outcome totals",
        });
        const items = within(legend).getAllByRole("listitem");
        expect(items.map((item) => item.textContent)).toEqual([
            "Wins266.67%",
            "Losses133.33%",
            "Breakeven00.00%",
        ]);
    });

    it("renders direction and symbol tables with real totals", () => {
        mount([trade(100), trade(-50, undefined, { direction: "short", symbol: "EURUSD" })]);
        const rows = panel("Long vs Short Performance").getAllByRole("row");
        expect(rows[1].textContent).toContain("Long1100.00%+100.00 USD");
        expect(rows[2].textContent).toContain("Short10.00%-50.00 USD");
        const symbols = panel("Performance by Symbol").getAllByRole("row");
        expect(symbols[1].textContent).toContain("XAUUSD1100.00%+100.00 USD");
        expect(symbols[2].textContent).toContain("EURUSD10.00%-50.00 USD");
    });

    it("shows unavailable rates for an untraded direction", () => {
        mount([trade(100)]);
        const short = panel("Long vs Short Performance").getAllByRole("row")[2];
        expect(within(short).getAllByText("—")).toHaveLength(2);
    });

    it("handles all breakeven trades", () => {
        mount([trade(0)]);
        expect(shown("Daily P&L").textContent).toBe("0.00 USD");
        const list = panel("Trade Distribution").getByRole("list", {
            name: "Trade outcome totals",
        });
        expect(within(list).getByText("100.00%")).toBeTruthy();
    });

    it("updates every panel after adding, editing and deleting trades", () => {
        const first = trade(100);
        const store = mount([first]);
        const secondInput = input(-50, new Date(2026, 11, 2, 9));
        const second = createTrade(secondInput);
        act(() => {
            store.dispatch(addTrade.fulfilled(second, "add", secondInput));
        });
        expect(shown("Daily P&L").textContent).toBe("+50.00 USD");
        const updated = { ...createTrade(input(200, new Date(2026, 11, 2, 9))), id: second.id };
        act(() => {
            store.dispatch(
                editTrade.fulfilled(updated, "edit", {
                    id: second.id,
                    changes: { exitPrice: 1200 },
                }),
            );
        });
        expect(shown("Monthly P&L").textContent).toBe("+300.00 USD");
        expect(shown("Performance by Symbol").textContent).toBe("+300.00 USD");
        act(() => {
            store.dispatch(removeTrade.fulfilled(first.id, "remove", first.id));
        });
        expect(shown("Long vs Short Performance").textContent).toBe("+200.00 USD");
        act(() => {
            store.dispatch(removeTrade.fulfilled(second.id, "remove-last", second.id));
        });
        expect(screen.getByText("Add a completed trade to see performance charts.")).toBeTruthy();
    });

    it("changes all chart data when switching account or currency in the Dashboard", async () => {
        mount(
            [
                trade(100),
                trade(-50, undefined, { accountCurrency: "EUR" }),
                trade(200, undefined, { accountId: "other" }),
            ],
            true,
        );
        await screen.findByRole("region", { name: "Performance charts" });
        expect(shown("Daily P&L").textContent).toBe("+100.00 USD");
        fireEvent.change(screen.getByLabelText("Account / currency"), {
            target: { value: JSON.stringify(["default-account", "EUR"]) },
        });
        expect(shown("Daily P&L").textContent).toBe("-50.00 EUR");
        expect(shown("Monthly P&L").textContent).toBe("-50.00 EUR");
        expect(shown("Performance by Symbol").textContent).toBe("-50.00 EUR");
        fireEvent.change(screen.getByLabelText("Account / currency"), {
            target: { value: JSON.stringify(["other", "USD"]) },
        });
        expect(shown("Daily P&L").textContent).toBe("+200.00 USD");
    });

    it("paginates all trading days and returns to the latest page", () => {
        mount(
            Array.from({ length: 31 }, (_, index) =>
                trade(index + 1, new Date(2026, 11, index + 1, 9)),
            ),
        );
        const daily = panel("Daily P&L");
        expect(daily.getByText("2–31 of 31")).toBeTruthy();
        expect(daily.getByRole<HTMLButtonElement>("button", { name: "Newer" }).disabled).toBe(true);
        fireEvent.click(daily.getByRole("button", { name: "Older" }));
        expect(daily.getByText("1–1 of 31")).toBeTruthy();
        expect(shown("Daily P&L").textContent).toBe("+1.00 USD");
        fireEvent.click(daily.getByRole("button", { name: "Newer" }));
        expect(daily.getByText("2–31 of 31")).toBeTruthy();
    });

    it("paginates all active months", () => {
        mount(
            Array.from({ length: 13 }, (_, index) => trade(index + 1, new Date(2025, index, 1, 9))),
        );
        const monthly = panel("Monthly P&L");
        expect(monthly.getByText("2–13 of 13")).toBeTruthy();
        fireEvent.click(monthly.getByRole("button", { name: "Older" }));
        expect(monthly.getByText("1–1 of 13")).toBeTruthy();
        expect(shown("Monthly P&L").textContent).toBe("+1.00 USD");
    });

    it("paginates ranked symbols without dropping the remaining instruments", () => {
        mount(
            Array.from({ length: 11 }, (_, index) =>
                trade(index + 1, undefined, { symbol: `SYMBOL${index + 1}` }),
            ),
        );
        const symbols = panel("Performance by Symbol");
        expect(symbols.getByText("1–10 of 11")).toBeTruthy();
        fireEvent.click(symbols.getByRole("button", { name: "Next" }));
        expect(symbols.getByText("11–11 of 11")).toBeTruthy();
        expect(symbols.getByRole("rowheader", { name: "SYMBOL1" })).toBeTruthy();
        expect(shown("Performance by Symbol").textContent).toBe("+1.00 USD");
        fireEvent.click(symbols.getByRole("button", { name: "Previous" }));
        expect(symbols.getByText("1–10 of 11")).toBeTruthy();
    });
});
