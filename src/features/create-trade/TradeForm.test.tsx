// @vitest-environment jsdom

import { StrictMode } from "react";
import { configureStore } from "@reduxjs/toolkit";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../../App";
import * as screenshotFiles from "../../entities/trade/screenshots/screenshotFiles";
import { screenshotStore } from "../../entities/trade/screenshots/screenshotStore";
import { createTrade } from "../../entities/trade/lib/createTrade";
import { tradesReducer } from "../../entities/trade/model/tradesSlice";
import { settingsReducer, setNotificationsEnabled } from "../settings/model/settingsSlice";
import { STORAGE_KEYS } from "../../shared/storage";

vi.mock("../../shared/config/env", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../shared/config/env")>();

    return {
        ...original,
        env: { ...original.env, apiMode: "local", mockDelay: 1 },
    };
});

function setup(path = "/trades/new", notificationsEnabled = true) {
    const store = configureStore({
        reducer: { settings: settingsReducer, trades: tradesReducer },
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

async function fillForm() {
    await waitFor(() => {
        const save = screen.getAllByRole<HTMLButtonElement>("button", { name: "Save trade" })[0];
        expect(save.disabled).toBe(false);
    });

    const change = (label: string, value: string) =>
        fireEvent.change(screen.getByLabelText(label), { target: { value } });

    change("Instrument", "XAUUSD");
    change("Entry price", "2650");
    change("Exit price", "2665");
    change("Position size (lots)", "0.1");
    change("Initial stop loss", "2645");
    change("Initial take profit", "2670");
    change("Commission (USD)", "5");
    change("Swap (USD)", "-1");
    change("Opened at", "2026-12-01T08:00");
    change("Closed at", "2026-12-01T09:00");
}

describe("Trade form integration", () => {
    beforeEach(() => localStorage.clear());

    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
        localStorage.clear();
    });

    it("initializes an empty trading journal", async () => {
        setup("/trades");

        expect(await screen.findByText("No trades yet")).toBeTruthy();
    });

    it("saves a trade, navigates to history and shows a notification", async () => {
        const store = setup();

        await fillForm();

        fireEvent.click(screen.getAllByRole("button", { name: "Save trade" })[0]);

        expect(await screen.findByRole("table", { name: "Trading history" })).toBeTruthy();
        expect(screen.getByText("+144.00 USD")).toBeTruthy();
        expect(await screen.findByText("Trade saved successfully.")).toBeTruthy();
        expect(store.getState().trades.ids).toHaveLength(1);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADES)!)).toHaveLength(1);
    });

    it("saves screenshots together with a trade and keeps only references in Redux", async () => {
        const image = "data:image/webp;base64,YWJj";
        const store = setup();
        vi.spyOn(screenshotFiles, "prepareScreenshot").mockResolvedValue(image);
        const save = vi.spyOn(screenshotStore, "save").mockResolvedValue(undefined);

        await fillForm();
        fireEvent.change(screen.getByLabelText("Upload trade screenshots"), {
            target: { files: [new File(["chart"], "chart.png", { type: "image/png" })] },
        });
        expect(await screen.findByText("1 / 5 images")).toBeTruthy();
        fireEvent.click(screen.getAllByRole("button", { name: "Save trade" })[0]);
        expect(await screen.findByRole("table", { name: "Trading history" })).toBeTruthy();
        const state = store.getState().trades;
        const trade = state.entities[state.ids[0]];
        expect(trade.screenshots[0]).toMatch(/^idb:/);
        expect(save).toHaveBeenCalledWith([{ reference: trade.screenshots[0], data: image }]);
        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).not.toContain("base64");
    });

    it("clears selected screenshots without writing to image storage", async () => {
        setup();
        vi.spyOn(screenshotFiles, "prepareScreenshot").mockResolvedValue(
            "data:image/webp;base64,YWJj",
        );
        const save = vi.spyOn(screenshotStore, "save");
        await fillForm();
        fireEvent.change(screen.getByLabelText("Upload trade screenshots"), {
            target: { files: [new File(["chart"], "chart.png", { type: "image/png" })] },
        });
        expect(await screen.findByText("1 / 5 images")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Clear form" }));
        expect(screen.getByText("0 / 5 images")).toBeTruthy();
        expect(save).not.toHaveBeenCalled();
    });

    it("restores existing trades on startup", async () => {
        const trade = createTrade({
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
            openedAt: "2026-12-01T08:00:00.000Z",
            closedAt: "2026-12-01T09:00:00.000Z",
            accountId: "default-account",
            accountCurrency: "USD",
        });

        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([trade]));

        setup("/trades");

        expect(await screen.findByText("XAUUSD")).toBeTruthy();
        expect(screen.getByText("+144.00 USD")).toBeTruthy();
    });

    it("keeps form values after a failed save", async () => {
        const store = setup("/trades/new", false);

        await fillForm();

        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("Storage unavailable");
        });

        vi.spyOn(console, "error").mockImplementation(() => {});

        fireEvent.click(screen.getAllByRole("button", { name: "Save trade" })[0]);

        expect(await screen.findByRole("alert")).toHaveProperty(
            "textContent",
            "Unable to save trades.",
        );
        expect(screen.getByLabelText<HTMLInputElement>("Entry price").value).toBe("2650");
        expect(store.getState().trades.ids).toHaveLength(0);
    });

    it("allows retrying a failed initial load", async () => {
        localStorage.setItem(STORAGE_KEYS.TRADES, "{invalid json");

        setup("/trades");

        expect(await screen.findByText("Stored trade data is invalid.")).toBeTruthy();

        localStorage.removeItem(STORAGE_KEYS.TRADES);

        fireEvent.click(screen.getByRole("button", { name: "Retry" }));

        expect(await screen.findByText("No trades yet")).toBeTruthy();
    });
});
