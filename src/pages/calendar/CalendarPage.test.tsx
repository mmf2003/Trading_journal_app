// @vitest-environment jsdom

import { configureStore } from "@reduxjs/toolkit";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../../App";
import { createTrade } from "../../entities/trade/lib/createTrade";
import { tradesReducer } from "../../entities/trade/model/tradesSlice";
import { editTrade, fetchTrades, removeTrade } from "../../entities/trade/model/tradesThunks";
import type { CreateTradeInput, Trade } from "../../entities/trade/model/types";
import { settingsReducer } from "../../features/settings/model/settingsSlice";
import { STORAGE_KEYS } from "../../shared/storage";
import { CalendarPage } from "./CalendarPage";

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

function trade(
    pnl: number,
    date = new Date(2026, 11, 1, 9),
    changes: Partial<CreateTradeInput> = {},
): Trade {
    return createTrade({
        ...base,
        exitPrice: base.entryPrice + pnl,
        openedAt: new Date(date.getTime() - 3600000).toISOString(),
        closedAt: date.toISOString(),
        ...changes,
    });
}

function mount(trades?: Trade[], fullApp = false) {
    const store = configureStore({ reducer: { trades: tradesReducer, settings: settingsReducer } });
    if (trades !== undefined) store.dispatch(fetchTrades.fulfilled(trades, "load", undefined));
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={["/calendar"]}>
                {fullApp ? <App /> : <CalendarPage />}
            </MemoryRouter>
        </Provider>,
    );
    return store;
}

const btn = (name: string) => screen.getByRole("button", { name });
const card = (name: string) => within(screen.getByRole("article", { name }));
const day = (date: string) => screen.getByRole("button", { name: new RegExp(`^${date},`) });
const monthHeading = (name: string) => screen.getByRole("heading", { name });
const table = (name: string) => screen.getByRole("table", { name });
const selectScope = (account: string, currency: string) =>
    fireEvent.change(screen.getByLabelText("Account / currency"), {
        target: { value: JSON.stringify([account, currency]) },
    });

beforeEach(() => {
    vi.setSystemTime(new Date(2026, 11, 26, 12));
    localStorage.clear();
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("Trading calendar page", () => {
    it("shows a loading state before journal initialization", () => {
        mount();
        expect(screen.getByRole("status").textContent).toBe("Loading calendar...");
        expect(screen.queryByRole("group", { name: "Monthly calendar" })).toBeNull();
    });

    it("shows an initial error and retries using persisted trades", async () => {
        const store = mount();
        act(() => {
            store.dispatch(fetchTrades.rejected(null, "load", undefined, "Storage unavailable"));
        });
        expect(screen.getByRole("alert").textContent).toContain("Storage unavailable");
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([trade(25)]));
        fireEvent.click(btn("Retry"));
        expect(await screen.findByRole("group", { name: "Monthly calendar" })).toBeTruthy();
        expect(card("Monthly net P&L").getByText("+25.00 USD")).toBeTruthy();
    });

    it("renders the current month, Monday-first, with no invented results", () => {
        mount([]);
        expect(monthHeading("December 2026")).toBeTruthy();
        expect(screen.getByText("No closed trades for December 2026.")).toBeTruthy();
        const calendar = screen.getByRole("group", { name: "Monthly calendar" });
        expect(within(calendar).getAllByRole("button")).toHaveLength(31);
        expect(within(calendar).getByText("Mon")).toBeTruthy();
        expect(card("Win rate").getByText("—")).toBeTruthy();
        expect(btn("Latest trade")).toHaveProperty("disabled", true);
        expect(day("2026-12-26").getAttribute("aria-current")).toBe("date");
    });

    it("renders the monthly totals and heatmap states for real trades", () => {
        mount([
            trade(100),
            trade(-50, new Date(2026, 11, 2, 9)),
            trade(0, new Date(2026, 11, 3, 9)),
        ]);
        expect(card("Monthly net P&L").getByText("+50.00 USD")).toBeTruthy();
        expect(card("Closed trades").getByText("3")).toBeTruthy();
        expect(card("Win rate").getByText("33.33%")).toBeTruthy();
        expect(card("Trading days").getByText("1 profitable · 1 losing · 1 flat")).toBeTruthy();
        expect(day("2026-12-01").className).toContain("tone-profit-3");
        expect(day("2026-12-02").className).toContain("tone-loss-2");
        expect(day("2026-12-03").className).toContain("tone-flat");
        expect(day("2026-12-04").className).toContain("tone-empty");
    });

    it("navigates across months and year boundaries and resets to this month", () => {
        mount([trade(5, new Date(2027, 0, 2, 9)), trade(10, new Date(2026, 10, 30, 9))]);
        fireEvent.click(btn("Next month"));
        expect(monthHeading("January 2027")).toBeTruthy();
        expect(card("Monthly net P&L").getByText("+5.00 USD")).toBeTruthy();
        fireEvent.click(btn("Previous month"));
        fireEvent.click(btn("Previous month"));
        expect(monthHeading("November 2026")).toBeTruthy();
        expect(card("Monthly net P&L").getByText("+10.00 USD")).toBeTruthy();
        fireEvent.click(btn("This month"));
        expect(monthHeading("December 2026")).toBeTruthy();
    });

    it("drills down to an exact day and links each trade to its detail page", () => {
        const first = trade(20, new Date(2026, 11, 1, 8), { strategy: "SMC" });
        const second = trade(-10, new Date(2026, 11, 1, 10), { symbol: "EURUSD" });
        mount([first, second, trade(90, new Date(2026, 11, 2, 9))]);
        fireEvent.click(day("2026-12-01"));
        expect(day("2026-12-01").getAttribute("aria-pressed")).toBe("true");
        const details = within(screen.getByRole("region", { name: "Selected day" }));
        expect(details.getByText("+10.00 USD")).toBeTruthy();
        expect(details.getByText("SMC")).toBeTruthy();
        expect(
            details
                .getAllByRole("link", { name: "View trade" })
                .map((link) => link.getAttribute("href")),
        ).toEqual([`/trades/${first.id}`, `/trades/${second.id}`]);
        expect(within(table("Selected day trades")).getAllByRole("row")).toHaveLength(3);
    });

    it("allows selecting an empty day without showing trades from other days", () => {
        mount([trade(5)]);
        fireEvent.click(day("2026-12-05"));
        expect(screen.getByText("No closed trades on this day.")).toBeTruthy();
        expect(screen.queryByRole("table", { name: "Selected day trades" })).toBeNull();
    });

    it("clears the day selection when changing month", () => {
        mount([trade(5)]);
        fireEvent.click(day("2026-12-01"));
        expect(table("Selected day trades")).toBeTruthy();
        fireEvent.click(btn("Next month"));
        expect(screen.queryByRole("region", { name: "Selected day" })).toBeNull();
        expect(screen.getByText("Select a day to view its closed trades.")).toBeTruthy();
    });

    it("jumps to the latest trade for the selected account", () => {
        mount([
            trade(30, new Date(2026, 9, 10, 9)),
            trade(99, new Date(2027, 0, 5, 9), { accountCurrency: "EUR" }),
        ]);
        fireEvent.click(btn("Latest trade"));
        expect(monthHeading("October 2026")).toBeTruthy();
        expect(day("2026-10-10").getAttribute("aria-pressed")).toBe("true");
        selectScope("default-account", "EUR");
        fireEvent.click(btn("Latest trade"));
        expect(monthHeading("January 2027")).toBeTruthy();
        expect(card("Monthly net P&L").getByText("+99.00 EUR")).toBeTruthy();
    });

    it("filters by account and currency and clears selected details", () => {
        mount([
            trade(10),
            trade(20, undefined, { accountCurrency: "EUR" }),
            trade(-30, undefined, { accountId: "other" }),
        ]);
        fireEvent.click(day("2026-12-01"));
        selectScope("default-account", "EUR");
        expect(card("Monthly net P&L").getByText("+20.00 EUR")).toBeTruthy();
        expect(screen.queryByRole("region", { name: "Selected day" })).toBeNull();
        selectScope("other", "USD");
        expect(card("Monthly net P&L").getByText("-30.00 USD")).toBeTruthy();
    });

    it("shows weekly totals and weekday totals for the selected month only", () => {
        mount([
            trade(10),
            trade(-5, new Date(2026, 11, 8, 9)),
            trade(50, new Date(2026, 10, 30, 9)),
        ]);
        const weekly = within(table("Weekly performance"));
        expect(weekly.getByRole("row", { name: /Dec 1–6/ }).textContent).toContain("+10.00 USD");
        expect(weekly.getByRole("row", { name: /Dec 7–13/ }).textContent).toContain("-5.00 USD");
        const weekday = within(table("Weekday performance"));
        expect(weekday.getByRole("row", { name: /Tuesday/ }).textContent).toContain("+5.00 USD");
        expect(weekday.getByRole("row", { name: /Monday/ }).textContent).toContain("—");
    });

    it("paginates a day with many trades and resets pagination on a different day", () => {
        mount([...Array.from({ length: 12 }, () => trade(1)), trade(5, new Date(2026, 11, 2, 9))]);
        fireEvent.click(day("2026-12-01"));
        expect(within(table("Selected day trades")).getAllByRole("row")).toHaveLength(11);
        fireEvent.click(btn("Next trades"));
        expect(within(table("Selected day trades")).getAllByRole("row")).toHaveLength(3);
        expect(btn("Next trades")).toHaveProperty("disabled", true);
        fireEvent.click(btn("Previous trades"));
        expect(within(table("Selected day trades")).getAllByRole("row")).toHaveLength(11);
        fireEvent.click(btn("Next trades"));
        fireEvent.click(day("2026-12-02"));
        expect(within(table("Selected day trades")).getAllByRole("row")).toHaveLength(2);
    });

    it("updates after Redux trade edits and deletion", () => {
        const first = trade(10);
        const store = mount([first]);
        fireEvent.click(day("2026-12-01"));
        const updated = { ...trade(-20), id: first.id };
        act(() => {
            store.dispatch(
                editTrade.fulfilled(updated, "edit", { id: first.id, changes: { exitPrice: 980 } }),
            );
        });
        expect(day("2026-12-01").className).toContain("tone-loss-3");
        expect(card("Monthly net P&L").getByText("-20.00 USD")).toBeTruthy();
        act(() => {
            store.dispatch(removeTrade.fulfilled(first.id, "delete", first.id));
        });
        expect(screen.getByText("No closed trades on this day.")).toBeTruthy();
        expect(card("Monthly net P&L").getByText("0.00 USD")).toBeTruthy();
    });

    it("retains selected account and updates heatmap after its last trade is deleted", () => {
        const eur = trade(20, undefined, { accountCurrency: "EUR" });
        const store = mount([trade(10), eur]);
        selectScope("default-account", "EUR");
        act(() => {
            store.dispatch(removeTrade.fulfilled(eur.id, "delete", eur.id));
        });
        expect(card("Monthly net P&L").getByText("0.00 EUR")).toBeTruthy();
        expect(day("2026-12-01").className).toContain("tone-empty");
    });

    it("keeps last results available while refreshing or after a refresh failure", () => {
        const store = mount([trade(50)]);
        act(() => {
            store.dispatch(fetchTrades.pending("refresh", undefined));
        });
        expect(screen.getByRole("status").textContent).toBe("Updating calendar...");
        expect(card("Monthly net P&L").getByText("+50.00 USD")).toBeTruthy();
        act(() => {
            store.dispatch(fetchTrades.rejected(null, "refresh", undefined, "Offline"));
        });
        expect(screen.getByRole("alert").textContent).toContain("Last available results");
        expect(card("Monthly net P&L").getByText("+50.00 USD")).toBeTruthy();
        expect(btn("Refresh trades")).toBeTruthy();
    });

    it("loads actual persisted data from the calendar route", async () => {
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([trade(50)]));
        mount(undefined, true);
        expect(await screen.findByRole("group", { name: "Monthly calendar" })).toBeTruthy();
        expect(card("Monthly net P&L").getByText("+50.00 USD")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Add trade" }).getAttribute("href")).toBe(
            "/trades/new",
        );
    });
});
