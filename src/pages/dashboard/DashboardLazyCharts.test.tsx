// @vitest-environment jsdom

import { configureStore } from "@reduxjs/toolkit";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import type { AnalyticsScope } from "../../entities/analytics/model/types";
import { createTrade } from "../../entities/trade/lib/createTrade";
import { tradesReducer } from "../../entities/trade/model/tradesSlice";
import { fetchTrades } from "../../entities/trade/model/tradesThunks";
import { settingsReducer } from "../../features/settings/model/settingsSlice";
import { DashboardPage } from "./DashboardPage";

const gate = vi.hoisted(() => {
    let release!: () => void;
    const promise = new Promise<void>((resolve) => {
        release = resolve;
    });
    return { promise, release };
});

vi.mock("./components/DashboardCharts", async () => {
    await gate.promise;
    return {
        DashboardCharts: ({ scope }: { scope: AnalyticsScope }) => (
            <section aria-label="Loaded chart scope">
                {scope.accountId} · {scope.accountCurrency}
            </section>
        ),
    };
});

afterEach(cleanup);

it("renders actual KPI cards before the chart module resolves and passes the latest scope", async () => {
    const usd = createTrade({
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
    });
    const eur = { ...usd, id: "eur", accountCurrency: "EUR" };
    const store = configureStore({ reducer: { trades: tradesReducer, settings: settingsReducer } });
    store.dispatch(fetchTrades.fulfilled([usd, eur], "load", undefined));
    render(
        <Provider store={store}>
            <MemoryRouter>
                <DashboardPage />
            </MemoryRouter>
        </Provider>,
    );

    const netPnl = within(screen.getByRole("article", { name: "Net P&L" }));
    expect(netPnl.getByText("+50.00 USD")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Loading performance charts...");
    expect(screen.queryByRole("region", { name: "Loaded chart scope" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Account / currency"), {
        target: { value: JSON.stringify(["default-account", "EUR"]) },
    });
    expect(netPnl.getByText("+50.00 EUR")).toBeTruthy();
    await act(async () => gate.release());
    expect((await screen.findByRole("region", { name: "Loaded chart scope" })).textContent).toBe(
        "default-account · EUR",
    );
    expect(screen.queryByText("Loading performance charts...")).toBeNull();
});
