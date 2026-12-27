// @vitest-environment jsdom

import { configureStore } from "@reduxjs/toolkit";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { Link, MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import { strategiesReducer } from "../../entities/strategy/model/strategiesSlice";
import { tradesReducer } from "../../entities/trade/model/tradesSlice";
import { fetchTrades } from "../../entities/trade/model/tradesThunks";
import { settingsReducer } from "../../features/settings/model/settingsSlice";
import { AppRouter } from "./AppRouter";

function mount(path: string) {
    const store = configureStore({
        reducer: {
            trades: tradesReducer,
            strategies: strategiesReducer,
            settings: settingsReducer,
        },
    });
    store.dispatch(fetchTrades.fulfilled([], "load", undefined));

    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[path]}>
                <Link to="/register">Open registration</Link>
                <Link to="/dashboard">Open dashboard</Link>
                <AppRouter />
            </MemoryRouter>
        </Provider>,
    );
}

afterEach(cleanup);

describe("Lazy AppRouter integration", () => {
    it("loads direct auth routes without the journal sidebar", async () => {
        mount("/login");
        expect(await screen.findByRole("heading", { name: "Login" })).toBeTruthy();
        expect(document.title).toBe("Login | Trading Journal");
        expect(screen.getByText(/Account authentication is planned/)).toBeTruthy();
        expect(screen.getByRole("link", { name: "Open journal" }).getAttribute("href")).toBe(
            "/dashboard",
        );
        expect(screen.queryByRole("navigation")).toBeNull();
        fireEvent.click(screen.getByRole("link", { name: "Open registration" }));
        expect(await screen.findByRole("heading", { name: "Create account" })).toBeTruthy();
        expect(document.title).toBe("Create account | Trading Journal");
        expect(screen.queryByRole("navigation")).toBeNull();
    });

    it("redirects unknown URLs to the dashboard and permits route navigation", async () => {
        mount("/not-a-route");
        expect(await screen.findByRole("heading", { name: "Performance overview" })).toBeTruthy();
        expect(document.title).toBe("Dashboard | Trading Journal");
        fireEvent.click(screen.getByRole("link", { name: "Trades" }));
        expect(await screen.findByRole("heading", { name: "Trading history" })).toBeTruthy();
        expect(document.title).toBe("Trades | Trading Journal");
        expect(screen.getByText("No trades yet")).toBeTruthy();
        fireEvent.click(screen.getByRole("link", { name: "Settings" }));
        expect(await screen.findByRole("heading", { name: "Application Settings" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Export CSV" })).toBeTruthy();
    });
});
