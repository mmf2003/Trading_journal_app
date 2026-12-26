// @vitest-environment jsdom

import { configureStore } from "@reduxjs/toolkit";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../../App";
import { strategiesApi } from "../../entities/strategy/api/strategiesApi";
import { strategiesReducer } from "../../entities/strategy/model/strategiesSlice";
import type { Strategy } from "../../entities/strategy/model/strategySchema";
import { fetchStrategies } from "../../entities/strategy/model/strategiesThunks";
import { createTrade } from "../../entities/trade/lib/createTrade";
import { tradesReducer } from "../../entities/trade/model/tradesSlice";
import { editTrade, fetchTrades } from "../../entities/trade/model/tradesThunks";
import type { CreateTradeInput, Trade } from "../../entities/trade/model/types";
import { settingsReducer } from "../../features/settings/model/settingsSlice";
import { STORAGE_KEYS } from "../../shared/storage";
import { StrategiesPage } from "./StrategiesPage";

vi.mock("../../shared/config/env", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../shared/config/env")>();
    return { ...original, env: { ...original.env, apiMode: "local", mockDelay: 1 } };
});

const start = "2026-12-01T08:00:00.000Z";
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
    openedAt: start,
    closedAt: "2026-12-01T09:00:00.000Z",
};
const trade = (pnl: number, strategy?: string, changes: Partial<CreateTradeInput> = {}) =>
    createTrade({ ...base, strategy, exitPrice: base.entryPrice + pnl, ...changes });
const playbook = (name: string): Strategy => ({
    id: name,
    name,
    description: "My strategy",
    entryRules: "Check setup",
    exitRules: "Follow exit rules",
    checklist: ["Check risk", "Confirm setup"],
    createdAt: start,
    updatedAt: start,
});

function mount(trades: Trade[] | undefined, items: Strategy[] = [], path?: string) {
    const store = configureStore({
        reducer: {
            trades: tradesReducer,
            settings: settingsReducer,
            strategies: strategiesReducer,
        },
    });
    if (trades !== undefined) store.dispatch(fetchTrades.fulfilled(trades, "load", undefined));
    localStorage.setItem(STORAGE_KEYS.STRATEGIES, JSON.stringify(items));
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[path ?? "/strategies"]}>
                {path ? <App /> : <StrategiesPage />}
            </MemoryRouter>
        </Provider>,
    );
    return store;
}

const btn = (name: string) => screen.getByRole("button", { name });
const input = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
const table = () => screen.getByRole("table", { name: "Strategy comparison" });
const detail = () => screen.getByRole("region", { name: "Selected strategy" });
const names = () =>
    within(table())
        .getAllByRole("row")
        .slice(1)
        .map((row) => within(row).getByRole("button").textContent);
const select = (name: string) => fireEvent.click(btn(name));
const ready = () => screen.findByRole("region", { name: "Strategy comparison" });

beforeEach(() => localStorage.clear());
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("Strategy playbook page", () => {
    it("loads an empty library", async () => {
        mount([]);
        expect(screen.getByRole("status").textContent).toBe("Loading playbooks...");
        await ready();
        expect(screen.getByText(/No strategies yet/)).toBeTruthy();
    });

    it("creates a playbook with rules and persists it", async () => {
        mount([]);
        await ready();
        select("New strategy");
        input("Strategy name", "SMC");
        input("Description", "Market structure");
        input("Entry rules", "Look for imbalance");
        input("Exit rules", "Follow recorded rules");
        input("Checklist (one item per line)", "Check risk\n\nConfirm setup");
        select("Save playbook");
        expect(await screen.findByRole("region", { name: "Selected strategy" })).toBeTruthy();
        expect(within(detail()).getByText("Market structure")).toBeTruthy();
        expect(within(detail()).getByText("Look for imbalance")).toBeTruthy();
        expect((await strategiesApi.getAll())[0]).toMatchObject({
            name: "SMC",
            checklist: ["Check risk", "Confirm setup"],
        });
    });

    it("rejects empty names and duplicate checklist items before saving", async () => {
        mount([]);
        await ready();
        select("New strategy");
        select("Save playbook");
        expect(screen.getByRole("alert").textContent).toContain("Strategy name is required");
        input("Strategy name", "SMC");
        input("Checklist (one item per line)", "Check risk\n check risk");
        select("Save playbook");
        expect(screen.getByRole("alert").textContent).toContain("unique");
        expect(await strategiesApi.getAll()).toEqual([]);
    });

    it("rejects duplicate names and retains unsaved fields", async () => {
        mount([], [playbook("SMC")]);
        await ready();
        select("New strategy");
        input("Strategy name", " smc ");
        input("Description", "Do not lose this draft");
        select("Save playbook");
        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(screen.getByRole("alert").textContent).toContain("already exists");
        expect((screen.getByLabelText("Description") as HTMLTextAreaElement).value).toBe(
            "Do not lose this draft",
        );
    });

    it("edits playbook fields and keeps the existing historical name", async () => {
        mount([trade(10, "SMC")], [playbook("SMC")]);
        await ready();
        select("SMC");
        select("Edit playbook");
        expect(screen.getByLabelText("Strategy name")).toHaveProperty("readOnly", true);
        input("Entry rules", "Updated rules");
        select("Save playbook");
        expect(await screen.findByText("Updated rules")).toBeTruthy();
        expect((await strategiesApi.getAll())[0]).toMatchObject({
            name: "SMC",
            entryRules: "Updated rules",
        });
        expect(
            within(detail())
                .getByText("Net P&L", { selector: "dt" })
                .parentElement?.querySelector("dd")?.textContent,
        ).toBe("+10.00 USD");
    });

    it("cancels editing without saving", async () => {
        mount([], [playbook("SMC")]);
        await ready();
        select("SMC");
        select("Edit playbook");
        input("Entry rules", "Unsaved");
        select("Cancel");
        expect(within(detail()).getByText("Check setup")).toBeTruthy();
        expect((await strategiesApi.getAll())[0].entryRules).toBe("Check setup");
    });

    it("supports checklist review and reset without changing stored trade data", async () => {
        mount([], [playbook("SMC")]);
        await ready();
        select("SMC");
        const checklist = within(screen.getByRole("region", { name: "Review checklist" }));
        fireEvent.click(checklist.getByRole("checkbox", { name: "Check risk" }));
        expect(checklist.getByText("1 / 2")).toBeTruthy();
        expect(checklist.getByRole("progressbar")).toHaveProperty("value", 1);
        select("Reset checklist");
        expect(checklist.getByText("0 / 2")).toBeTruthy();
        expect((await strategiesApi.getAll())[0].checklist).toEqual([
            "Check risk",
            "Confirm setup",
        ]);
    });

    it("creates a playbook from an existing historical strategy name", async () => {
        mount([trade(50, "Legacy")]);
        await ready();
        expect(within(table()).getByText("History only")).toBeTruthy();
        select("Legacy");
        select("Create playbook");
        expect(screen.getByLabelText("Strategy name")).toHaveProperty("value", "Legacy");
        select("Save playbook");
        expect(await screen.findByText("Saved playbook")).toBeTruthy();
        expect(within(detail()).getAllByText("+50.00 USD").length).toBeGreaterThan(0);
    });

    it("requires confirmation and deletes only the playbook, keeping historical trades", async () => {
        const record = trade(50, "SMC");
        const store = mount([record], [playbook("SMC")]);
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([record]));
        await ready();
        select("SMC");
        select("Delete playbook");
        expect(screen.getByRole("group", { name: "Confirm deletion" })).toBeTruthy();
        select("Keep playbook");
        expect(screen.queryByRole("group", { name: "Confirm deletion" })).toBeNull();
        select("Delete playbook");
        select("Confirm delete");
        expect(
            await screen.findByText("Recorded in trade history · no saved playbook"),
        ).toBeTruthy();
        expect(await strategiesApi.getAll()).toEqual([]);
        expect(store.getState().trades.ids).toEqual([record.id]);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADES)!)).toEqual([record]);
    });

    it("shows scoped metrics, real linked-trade links and unassigned count", async () => {
        const first = trade(100, "SMC");
        const second = trade(-50, " smc ");
        mount([first, second, trade(7)], [playbook("SMC")]);
        await ready();
        expect(screen.getByText(/1 trades without a strategy/)).toBeTruthy();
        select("SMC");
        const linked = within(screen.getByRole("table", { name: "Linked trades" }));
        expect(
            linked
                .getAllByRole("link", { name: "View trade" })
                .map((link) => link.getAttribute("href"))
                .sort(),
        ).toEqual([`/trades/${first.id}`, `/trades/${second.id}`].sort());
        expect(within(detail()).getAllByText("+50.00 USD").length).toBeGreaterThan(0);
        expect(within(detail()).getByText("50.00%")).toBeTruthy();
    });

    it("switches account and currency without combining P&L", async () => {
        mount(
            [
                trade(10, "A"),
                trade(20, "A", { accountCurrency: "EUR" }),
                trade(-30, "A", { accountId: "other" }),
            ],
            [playbook("A")],
        );
        await ready();
        select("A");
        input("Account / currency", JSON.stringify(["default-account", "EUR"]));
        expect(within(detail()).getAllByText("+20.00 EUR").length).toBeGreaterThan(0);
        input("Account / currency", JSON.stringify(["other", "USD"]));
        expect(within(detail()).getAllByText("-30.00 USD").length).toBeGreaterThan(0);
    });

    it("searches, sorts and paginates comparison rows", async () => {
        mount(
            [trade(100, "A")],
            [...Array.from({ length: 11 }, (_, i) => playbook(`Strategy ${i}`)), playbook("A")],
        );
        await ready();
        expect(names()).toHaveLength(10);
        expect(names()[0]).toBe("A");
        select("Next");
        expect(names()).toHaveLength(2);
        input("Search strategies", "strategy 10");
        expect(names()).toEqual(["Strategy 10"]);
        input("Search strategies", "");
        input("Sort by", "name");
        expect(names()[0]).toBe("A");
        expect(btn("Previous")).toHaveProperty("disabled", true);
    });

    it("updates metrics immediately after a Redux trade edit", async () => {
        const first = trade(10, "A");
        const store = mount([first], [playbook("A")]);
        await ready();
        select("A");
        const updated = { ...trade(-20, "A"), id: first.id };
        act(() => {
            store.dispatch(
                editTrade.fulfilled(updated, "edit", { id: first.id, changes: { exitPrice: 980 } }),
            );
        });
        expect(within(detail()).getAllByText("-20.00 USD").length).toBeGreaterThan(0);
    });

    it("shows unavailable trade statistics until trade data is loaded", async () => {
        mount(undefined, [playbook("A")]);
        await ready();
        expect(screen.getByText(/Trade statistics unavailable/)).toBeTruthy();
        select("A");
        expect(within(detail()).getByText("Trade statistics are not available yet.")).toBeTruthy();
    });

    it("recovers from an initial strategy load failure", async () => {
        const spy = vi.spyOn(strategiesApi, "getAll").mockRejectedValueOnce(new Error("Offline"));
        mount([], [playbook("A")]);
        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(screen.getByRole("alert").textContent).toContain("Offline");
        select("Retry strategies");
        await ready();
        expect(names()).toEqual(["A"]);
        expect(spy).toHaveBeenCalledTimes(2);
    });

    it("loads stored playbooks and trades when opening the real route", async () => {
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([trade(25, "A")]));
        mount(undefined, [playbook("A")], "/strategies");
        await ready();
        await waitFor(() => expect(within(table()).getAllByText("+25.00 USD")[0]).toBeTruthy());
    });

    it("offers saved strategy names in the real trade form while permitting manual names", async () => {
        mount(undefined, [playbook("SMC")], "/trades/new");
        await waitFor(() =>
            expect(
                document.querySelector("#journal-strategy-options option")?.getAttribute("value"),
            ).toBe("SMC"),
        );
        input("Strategy", "My custom name");
        expect(screen.getByLabelText("Strategy")).toHaveProperty("value", "My custom name");
    });

    it("persists a trade with a saved strategy name through the real form", async () => {
        const store = mount(undefined, [playbook("SMC")], "/trades/new");
        await waitFor(() =>
            expect(
                document.querySelector("#journal-strategy-options option")?.getAttribute("value"),
            ).toBe("SMC"),
        );
        await waitFor(() =>
            expect(
                screen.getAllByRole<HTMLButtonElement>("button", { name: "Save trade" })[0]
                    .disabled,
            ).toBe(false),
        );
        input("Instrument", "XAUUSD");
        input("Entry price", "2650");
        input("Exit price", "2665");
        input("Position size (lots)", "0.1");
        input("Initial stop loss", "2645");
        input("Initial take profit", "2670");
        input("Commission (USD)", "5");
        input("Swap (USD)", "-1");
        input("Opened at", "2026-12-01T08:00");
        input("Closed at", "2026-12-01T09:00");
        input("Strategy", "SMC");
        fireEvent.click(screen.getAllByRole("button", { name: "Save trade" })[0]);
        expect(await screen.findByRole("table", { name: "Trading history" })).toBeTruthy();
        expect(Object.values(store.getState().trades.entities)[0].strategy).toBe("SMC");
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADES)!)[0].strategy).toBe("SMC");
    });

    it("keeps saved comparison data available during refresh", async () => {
        const store = mount([trade(10, "A")], [playbook("A")]);
        await ready();
        act(() => {
            store.dispatch(fetchStrategies.pending("refresh", undefined));
        });
        expect(screen.getByRole("status").textContent).toBe("Updating playbooks...");
        expect(within(table()).getAllByText("+10.00 USD")[0]).toBeTruthy();
    });
});
