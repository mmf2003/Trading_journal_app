// @vitest-environment jsdom

import { StrictMode } from "react";
import { configureStore } from "@reduxjs/toolkit";

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../../App";

import { tradesApi } from "../../entities/trade/api/tradesApi";

import { createTrade } from "../../entities/trade/lib/createTrade";

import { tradesReducer } from "../../entities/trade/model/tradesSlice";

import type { Trade } from "../../entities/trade/model/types";

import {
    settingsReducer,
    setNotificationsEnabled,
} from "../../features/settings/model/settingsSlice";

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

// JSDOM does not implement the native modal lifecycle in all versions.
// Supply only the missing DOM methods;
// the application uses the real dialog in browsers.

const dialogPrototype = HTMLDialogElement.prototype;

const addedMethods: string[] = [];

beforeAll(() => {
    if (typeof dialogPrototype.showModal !== "function") {
        Object.defineProperty(dialogPrototype, "showModal", {
            configurable: true,

            value(this: HTMLDialogElement) {
                this.setAttribute("open", "");
            },
        });

        addedMethods.push("showModal");
    }

    if (typeof dialogPrototype.close !== "function") {
        Object.defineProperty(dialogPrototype, "close", {
            configurable: true,

            value(this: HTMLDialogElement) {
                this.removeAttribute("open");
            },
        });

        addedMethods.push("close");
    }
});

afterAll(() => {
    addedMethods.forEach((method) => Reflect.deleteProperty(dialogPrototype, method));
});

function makeTrade(symbol = "XAUUSD"): Trade {
    return createTrade({
        symbol,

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

        openedAt: "2026-12-01T08:00:00.000Z",
        closedAt: "2026-12-01T09:00:00.000Z",

        accountId: "default-account",
        accountCurrency: "USD",
    });
}

function seed(...trades: Trade[]) {
    localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify(trades));
}

function stored(): Trade[] {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADES) ?? "[]");
}

function mount(path: string, notificationsEnabled = true) {
    const store = configureStore({
        reducer: {
            trades: tradesReducer,

            settings: settingsReducer,
        },
    });

    store.dispatch(setNotificationsEnabled(notificationsEnabled));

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

async function open(trades = [makeTrade()], notificationsEnabled = true) {
    seed(...trades);

    const store = mount(`/trades/${trades[0].id}`, notificationsEnabled);

    const trigger = await screen.findByRole<HTMLButtonElement>("button", {
        name: "Delete trade",
    });

    return {
        trade: trades[0],
        store,
        trigger,
    };
}

function showDialog(trigger: HTMLButtonElement) {
    trigger.focus();

    fireEvent.click(trigger);

    return screen.getByRole("alertdialog", {
        name: "Delete trade?",
    });
}

function confirm(dialog: HTMLElement) {
    fireEvent.click(
        within(dialog).getByRole("button", {
            name: "Delete trade",
        }),
    );
}

function cancel(dialog: HTMLElement) {
    fireEvent.click(
        within(dialog).getByRole("button", {
            name: "Cancel",
        }),
    );
}

function escape(dialog: HTMLElement) {
    // Browsers dispatch the native cancel event on Escape.

    fireEvent(
        dialog,
        new Event("cancel", {
            cancelable: true,
        }),
    );
}

describe("Delete trade", () => {
    beforeEach(() => localStorage.clear());

    afterEach(() => {
        cleanup();

        vi.restoreAllMocks();

        localStorage.clear();
    });

    it("opens a confirmation dialog with the trade identity and safe initial focus", async () => {
        const { trigger } = await open();

        const before = localStorage.getItem(STORAGE_KEYS.TRADES);

        const dialog = showDialog(trigger);

        expect(dialog.hasAttribute("open")).toBe(true);

        expect(dialog.getAttribute("aria-modal")).toBe("true");

        expect(within(dialog).getByText(/Delete the XAUUSD trade closed on/)).toBeTruthy();

        expect(within(dialog).getByText(/This action cannot be undone/)).toBeTruthy();

        expect(document.activeElement).toBe(
            within(dialog).getByRole("button", {
                name: "Cancel",
            }),
        );

        expect(document.body.style.overflow).toBe("hidden");

        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).toBe(before);
    });

    it("cancels without deleting and restores focus and page scrolling", async () => {
        const { trade, store, trigger } = await open();

        const before = localStorage.getItem(STORAGE_KEYS.TRADES);

        const overflow = document.body.style.overflow;

        const dialog = showDialog(trigger);

        cancel(dialog);

        expect(screen.queryByRole("alertdialog")).toBeNull();

        expect(document.activeElement).toBe(trigger);

        expect(document.body.style.overflow).toBe(overflow);

        expect(store.getState().trades.entities[trade.id]).toEqual(trade);

        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).toBe(before);
    });

    it("cancels on the native Escape event without deleting", async () => {
        const { trigger } = await open();

        const before = localStorage.getItem(STORAGE_KEYS.TRADES);

        const dialog = showDialog(trigger);

        escape(dialog);

        expect(screen.queryByRole("alertdialog")).toBeNull();

        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).toBe(before);
    });

    it("keeps the dialog open when its content is clicked and closes on the backdrop", async () => {
        const { trigger } = await open();

        const dialog = showDialog(trigger);

        fireEvent.click(
            within(dialog).getByRole("heading", {
                name: "Delete trade?",
            }),
        );

        expect(screen.getByRole("alertdialog")).toBe(dialog);

        fireEvent.click(dialog);

        expect(screen.queryByRole("alertdialog")).toBeNull();

        expect(stored()).toHaveLength(1);
    });

    it("deletes only the selected trade, updates Redux and returns to history", async () => {
        const selected = makeTrade();

        const other = makeTrade("EURUSD");

        const { trigger, store } = await open([selected, other]);

        confirm(showDialog(trigger));

        const table = await screen.findByRole("table", {
            name: "Trading history",
        });

        expect(within(table).getByText("EURUSD")).toBeTruthy();

        expect(within(table).queryByText("XAUUSD")).toBeNull();

        expect(stored()).toEqual([other]);

        expect(store.getState().trades.entities[selected.id]).toBeUndefined();

        expect(store.getState().trades.entities[other.id]).toEqual(other);

        expect(await screen.findByText("Trade deleted successfully.")).toBeTruthy();
    });

    it("shows the empty history when the last trade is deleted and persists it", async () => {
        const { trigger } = await open();

        confirm(showDialog(trigger));

        expect(await screen.findByText("No trades yet")).toBeTruthy();

        expect(stored()).toEqual([]);

        cleanup();

        mount("/trades");

        expect(await screen.findByText("No trades yet")).toBeTruthy();
    });

    it("supports deleting a trade without toast notifications", async () => {
        const { trigger } = await open([makeTrade()], false);

        confirm(showDialog(trigger));

        await screen.findByText("No trades yet");

        expect(screen.queryByText("Trade deleted successfully.")).toBeNull();
    });

    it("prevents a second request or dismissal while deletion is pending", async () => {
        const { trigger, trade } = await open();

        const originalRemove = tradesApi.remove.bind(tradesApi);

        let release!: () => void;

        const gate = new Promise<void>((resolve) => {
            release = resolve;
        });

        const spy = vi.spyOn(tradesApi, "remove").mockImplementation(async (id) => {
            await gate;

            return originalRemove(id);
        });

        const dialog = showDialog(trigger);

        const button = within(dialog).getByRole<HTMLButtonElement>("button", {
            name: "Delete trade",
        });

        fireEvent.click(button);

        const pending = await within(dialog).findByRole<HTMLButtonElement>("button", {
            name: "Deleting...",
        });

        expect(pending.disabled).toBe(true);

        expect(
            within(dialog).getByRole<HTMLButtonElement>("button", {
                name: "Cancel",
            }).disabled,
        ).toBe(true);

        expect(dialog.getAttribute("aria-busy")).toBe("true");

        fireEvent.click(pending);

        cancel(dialog);

        escape(dialog);

        fireEvent.click(dialog);

        expect(screen.getByRole("alertdialog")).toBe(dialog);

        expect(spy).toHaveBeenCalledTimes(1);

        expect(stored()).toEqual([trade]);

        await act(async () => release());

        expect(await screen.findByText("No trades yet")).toBeTruthy();
    });

    it("keeps the selected trade after a storage failure and supports retry", async () => {
        const { trade, store, trigger } = await open([makeTrade()], false);

        const before = localStorage.getItem(STORAGE_KEYS.TRADES);

        const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("Storage unavailable");
        });

        vi.spyOn(console, "error").mockImplementation(() => {});

        const dialog = showDialog(trigger);

        confirm(dialog);

        expect(await within(dialog).findByRole("alert")).toHaveProperty(
            "textContent",
            "Unable to save trades.",
        );

        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).toBe(before);

        expect(store.getState().trades.entities[trade.id]).toEqual(trade);

        spy.mockRestore();

        confirm(dialog);

        expect(await screen.findByText("No trades yet")).toBeTruthy();

        expect(stored()).toEqual([]);
    });

    it("clears the previous error after cancelling and reopening", async () => {
        const { trigger } = await open([makeTrade()], false);

        vi.spyOn(tradesApi, "remove").mockRejectedValueOnce(new Error("Temporary error"));

        const dialog = showDialog(trigger);

        confirm(dialog);

        expect(await within(dialog).findByText("Temporary error")).toBeTruthy();

        cancel(dialog);

        const reopened = showDialog(trigger);

        expect(within(reopened).queryByRole("alert")).toBeNull();

        expect(stored()).toHaveLength(1);
    });

    it("reports not found when a deleted route is opened again", async () => {
        const { trigger, trade } = await open();

        confirm(showDialog(trigger));

        await screen.findByText("No trades yet");

        cleanup();

        mount(`/trades/${trade.id}`);

        expect(
            await screen.findByRole("heading", {
                name: "Trade not found",
            }),
        ).toBeTruthy();

        expect(
            screen.queryByRole("button", {
                name: "Delete trade",
            }),
        ).toBeNull();
    });

    it("does not expose deletion while loading an unknown route", async () => {
        seed(makeTrade());

        mount("/trades/unknown");

        expect(
            screen.queryByRole("button", {
                name: "Delete trade",
            }),
        ).toBeNull();

        await waitFor(() => {
            expect(
                screen.getByRole("heading", {
                    name: "Trade not found",
                }),
            ).toBeTruthy();
        });

        expect(
            screen.queryByRole("button", {
                name: "Delete trade",
            }),
        ).toBeNull();

        expect(stored()).toHaveLength(1);
    });
});
