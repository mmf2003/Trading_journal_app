// @vitest-environment jsdom

import { StrictMode } from "react";
import { configureStore } from "@reduxjs/toolkit";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../../App";
import * as screenshotFiles from "../../entities/trade/screenshots/screenshotFiles";
import { screenshotStore } from "../../entities/trade/screenshots/screenshotStore";
import { createTrade } from "../../entities/trade/lib/createTrade";
import { tradesReducer } from "../../entities/trade/model/tradesSlice";
import type { CreateTradeInput, Trade } from "../../entities/trade/model/types";
import {
    settingsReducer,
    setCurrency,
    setNotificationsEnabled,
} from "../../features/settings/model/settingsSlice";
import { STORAGE_KEYS } from "../../shared/storage";

vi.mock("../../shared/config/env", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../shared/config/env")>();
    return {
        ...original,
        env: { ...original.env, apiMode: "local", mockDelay: 1 },
    };
});

function makeTrade(changes: Partial<CreateTradeInput> = {}): Trade {
    return {
        ...createTrade({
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
            openedAt: "2026-12-01T08:00:12.345Z",
            closedAt: "2026-12-01T09:00:12.345Z",
            strategy: "SMC",
            setup: "Imbalance + FVG",
            session: "london",
            emotion: "calm",
            followedPlan: false,
            notes: "Initial notes",
            accountId: "account-1",
            accountCurrency: "USD",
            ...changes,
        }),
        screenshots: ["example.png"],
        createdAt: "2026-12-01T10:00:00.000Z",
        updatedAt: "2026-12-01T10:00:00.000Z",
    };
}

function seed(...trades: Trade[]) {
    localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify(trades));
}

function stored(): Trade[] {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADES) ?? "[]");
}

function mount(path: string, currency: "USD" | "EUR" = "USD", notifications = true) {
    const store = configureStore({
        reducer: { trades: tradesReducer, settings: settingsReducer },
    });
    store.dispatch(setCurrency(currency));
    store.dispatch(setNotificationsEnabled(notifications));

    render(
        <StrictMode>
            <Provider store={store}>
                <MemoryRouter initialEntries={[path]}>
                    <App />
                </MemoryRouter>
            </Provider>
        </StrictMode>,
    );

    return store;
}

function editPath(id: string) {
    return `/trades/${id}/edit`;
}

function value(label: string): string {
    return screen.getByLabelText<HTMLInputElement>(label).value;
}

function change(label: string, next: string) {
    fireEvent.change(screen.getByLabelText(label), { target: { value: next } });
}

function save() {
    fireEvent.click(screen.getAllByRole("button", { name: "Save changes" })[0]);
}

async function open(trade = makeTrade(), currency: "USD" | "EUR" = "USD", notifications = true) {
    seed(trade);
    const store = mount(editPath(trade.id), currency, notifications);
    await screen.findByRole("heading", { name: "Edit trade" });
    return { trade, store };
}

describe("Edit trade", () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
        localStorage.clear();
    });

    it("loads a direct edit route and fills existing form values", async () => {
        const { trade } = await open();
        expect(value("Instrument")).toBe("XAUUSD");
        expect(value("Direction")).toBe("long");
        expect(value("Entry price")).toBe("2650");
        expect(value("Exit price")).toBe("2665");
        expect(value("Contract size")).toBe("100");
        expect(value("Strategy")).toBe("SMC");
        expect(value("Setup")).toBe("Imbalance + FVG");
        expect(value("Trading session")).toBe("london");
        expect(value("Emotional state")).toBe("calm");
        expect(value("Trading plan")).toBe("false");
        expect(value("Notes")).toBe("Initial notes");
        expect(new Date(value("Opened at")).toISOString()).toBe(trade.openedAt);
        expect(new Date(value("Closed at")).toISOString()).toBe(trade.closedAt);
    });

    it("opens the edit form from the details page", async () => {
        const trade = makeTrade();
        seed(trade);
        mount(`/trades/${trade.id}`);
        const link = await screen.findByRole("link", { name: "Edit trade" });
        expect(link.getAttribute("href")).toBe(editPath(trade.id));
        fireEvent.click(link);
        expect(await screen.findByRole("heading", { name: "Edit trade" })).toBeTruthy();
        expect(value("Entry price")).toBe("2650");
    });

    it("updates a trade in place, recalculates results and preserves immutable metadata", async () => {
        const trade = makeTrade();
        const other = makeTrade({ symbol: "BTCUSD" });
        seed(trade, other);
        const store = mount(editPath(trade.id));
        await screen.findByRole("heading", { name: "Edit trade" });

        change("Exit price", "2645");
        change("Initial stop loss", "2640");
        change("Notes", "Updated notes");
        change("Trading plan", "true");
        save();

        expect(await screen.findByText("-56.00 USD")).toBeTruthy();
        expect(screen.getByText("-0.56 R")).toBeTruthy();
        expect(screen.getByText("Loss")).toBeTruthy();
        expect(screen.getByText("Updated notes")).toBeTruthy();
        expect(await screen.findByText("Trade updated successfully.")).toBeTruthy();

        const updated = store.getState().trades.entities[trade.id]!;
        expect(updated).toMatchObject({
            id: trade.id,
            accountId: trade.accountId,
            accountCurrency: trade.accountCurrency,
            createdAt: trade.createdAt,
            screenshots: trade.screenshots,
            exitPrice: 2645,
            riskAmount: 100,
            riskPercent: 1,
            netPnl: -56,
            rMultiple: -0.56,
            followedPlan: true,
        });
        expect(Date.parse(updated.updatedAt)).toBeGreaterThan(Date.parse(trade.updatedAt));
        expect(stored()).toHaveLength(2);
        expect(stored().find((item) => item.id === trade.id)).toEqual(updated);
        expect(stored().find((item) => item.id === other.id)).toEqual(other);
    });

    it("replaces a screenshot in the edit form and displays it after remounting trade details", async () => {
        const image = "data:image/webp;base64,YWJj";
        const { trade } = await open();
        vi.spyOn(screenshotFiles, "prepareScreenshot").mockResolvedValue(image);
        vi.spyOn(screenshotStore, "save").mockResolvedValue(undefined);
        vi.spyOn(screenshotStore, "read").mockResolvedValue(image);
        fireEvent.click(screen.getByRole("button", { name: "Remove screenshot 1" }));
        fireEvent.change(screen.getByLabelText("Upload trade screenshots"), {
            target: { files: [new File(["chart"], "chart.png", { type: "image/png" })] },
        });
        expect(await screen.findByText("1 / 5 images")).toBeTruthy();
        save();
        await screen.findByRole("heading", { name: "Trade screenshots" });
        await screen.findByRole("link", { name: "Edit trade" });
        expect(stored()[0].screenshots[0]).toMatch(/^idb:/);
        cleanup();
        mount(`/trades/${trade.id}`);
        expect((await screen.findByRole("img", { name: "Screenshot 1" })).getAttribute("src")).toBe(
            image,
        );
    });

    it("restores edited values after a fresh mount", async () => {
        const { trade } = await open();
        change("Exit price", "2670");
        save();
        await screen.findByText("+194.00 USD");

        cleanup();
        mount(editPath(trade.id));

        await screen.findByRole("heading", { name: "Edit trade" });
        expect(value("Exit price")).toBe("2670");
        expect(stored()).toHaveLength(1);
    });

    it("keeps the trade currency even when current settings use another currency", async () => {
        const { trade } = await open(makeTrade(), "EUR");
        expect(value("Commission (USD)")).toBe("5");
        expect(value("Balance before trade (USD)")).toBe("10000");
        save();
        expect(await screen.findByText("+144.00 USD")).toBeTruthy();
        expect(stored()[0].accountCurrency).toBe(trade.accountCurrency);
    });

    it("preserves exact original timestamps when editing another field", async () => {
        const { trade } = await open();
        change("Notes", "Only the notes changed");
        save();
        await screen.findByText("Only the notes changed");
        expect(stored()[0].openedAt).toBe(trade.openedAt);
        expect(stored()[0].closedAt).toBe(trade.closedAt);
    });

    it("converts a changed local timestamp back to UTC and recalculates duration", async () => {
        const { trade } = await open();
        const newClose = new Date("2026-12-01T10:30:00");
        const originalOpen = new Date(trade.openedAt);
        // Avoid a timezone-dependent reversed date.
        newClose.setTime(originalOpen.getTime() + 90 * 60_000);
        const offset = newClose.getTimezoneOffset() * 60_000;
        const localValue = new Date(newClose.getTime() - offset).toISOString().slice(0, -1);
        change("Closed at", localValue);
        save();
        await screen.findByText("1h 30m");
        expect(stored()[0].closedAt).toBe(newClose.toISOString());
        expect(stored()[0].durationMinutes).toBe(90);
    });

    it("preserves an imported instrument and missing optional context", async () => {
        const trade = makeTrade({
            symbol: "GBPCHF",
            strategy: undefined,
            setup: undefined,
            notes: undefined,
            session: undefined,
            emotion: undefined,
            followedPlan: undefined,
        });

        await open(trade);
        expect(value("Instrument")).toBe("GBPCHF");
        expect(value("Trading session")).toBe("");
        expect(value("Emotional state")).toBe("");
        expect(value("Trading plan")).toBe("");
        change("Trading session", "london");
        change("Emotional state", "calm");
        change("Trading plan", "true");
        fireEvent.click(screen.getByRole("button", { name: "Reset changes" }));
        expect(value("Trading session")).toBe("");
        expect(value("Emotional state")).toBe("");
        expect(value("Trading plan")).toBe("");
        save();
        await screen.findByRole("heading", { name: "GBPCHF" });
        expect(stored()[0].symbol).toBe("GBPCHF");
        expect(stored()[0].session).toBeUndefined();
        expect(stored()[0].emotion).toBeUndefined();
        expect(stored()[0].followedPlan).toBeUndefined();
        expect(stored()[0].notes).toBeUndefined();
    });

    it("rejects invalid edits without modifying the trade", async () => {
        await open();
        const before = localStorage.getItem(STORAGE_KEYS.TRADES);
        change("Initial stop loss", "2700");
        save();
        expect(
            await screen.findByText("For a Long trade, stop loss must be below entry price"),
        ).toBeTruthy();
        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).toBe(before);
    });

    it("cancels editing without saving changes", async () => {
        await open();
        const before = localStorage.getItem(STORAGE_KEYS.TRADES);
        change("Entry price", "2651");
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(await screen.findByText("+144.00 USD")).toBeTruthy();
        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).toBe(before);
    });

    it("resets the form to the original trade instead of clearing it", async () => {
        await open();
        change("Exit price", "2600");
        change("Trading plan", "true");
        fireEvent.click(screen.getByRole("button", { name: "Reset changes" }));
        expect(value("Exit price")).toBe("2665");
        expect(value("Trading plan")).toBe("false");
    });

    it("preserves unsaved values on update failure and allows another save", async () => {
        const { trade, store } = await open(makeTrade(), "USD", false);
        const before = localStorage.getItem(STORAGE_KEYS.TRADES);
        const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("Storage unavailable");
        });
        vi.spyOn(console, "error").mockImplementation(() => {});
        change("Notes", "Retry this update");
        save();

        expect(await screen.findByText("Unable to save trades.")).toBeTruthy();
        expect(value("Notes")).toBe("Retry this update");
        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).toBe(before);
        expect(store.getState().trades.entities[trade.id]?.notes).toBe(trade.notes);

        spy.mockRestore();
        save();
        expect(await screen.findByText("Retry this update")).toBeTruthy();
        expect(stored()[0].notes).toBe("Retry this update");
    });

    it("shows not found after loading an unknown id", async () => {
        seed(makeTrade());
        mount("/trades/unknown/edit");
        expect(screen.getByRole("status").textContent).toBe("Loading trade...");
        expect(await screen.findByRole("heading", { name: "Trade not found" })).toBeTruthy();
    });

    it("retries the initial load when storage data is invalid", async () => {
        const trade = makeTrade();
        localStorage.setItem(STORAGE_KEYS.TRADES, "invalid");
        mount(editPath(trade.id));
        await screen.findByText("Stored trade data is invalid.");
        seed(trade);
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        expect(await screen.findByRole("heading", { name: "Edit trade" })).toBeTruthy();
    });
});
