// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { configureStore } from "@reduxjs/toolkit";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { strategiesReducer } from "../../../entities/strategy/model/strategiesSlice";
import { tradesReducer } from "../../../entities/trade/model/tradesSlice";
import { fetchTrades } from "../../../entities/trade/model/tradesThunks";
import { settingsReducer } from "../../settings/model/settingsSlice";
import { env } from "../../../shared/config/env";
import { STORAGE_KEYS } from "../../../shared/storage";
import { SettingsPage } from "../../../pages/settings/SettingsPage";
import { backup, defaultSettings, strategy, trade } from "../__tests__/fixtures";
import { downloadFile } from "../lib/downloadFile";

vi.mock("../lib/downloadFile", () => ({ downloadFile: vi.fn() }));

function setup() {
    const store = configureStore({
        reducer: {
            settings: settingsReducer,
            trades: tradesReducer,
            strategies: strategiesReducer,
        },
    });
    render(
        <Provider store={store}>
            <SettingsPage />
        </Provider>,
    );
    const panel = within(screen.getByRole("article", { name: "Data management" }));
    return { store, panel };
}

function choose(text: string) {
    const file = new File([text], "journal.json", { type: "application/json" });
    fireEvent.change(screen.getByLabelText("Choose JSON backup"), { target: { files: [file] } });
}

describe("Data management in Settings", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
        env.apiMode = "local";
    });

    afterEach(() => {
        cleanup();
        localStorage.clear();
        vi.restoreAllMocks();
        env.apiMode = "local";
    });

    it("exports a CSV with current durable records", () => {
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([trade()]));
        const { panel } = setup();
        fireEvent.click(panel.getByRole("button", { name: "Export CSV" }));
        expect(downloadFile).toHaveBeenCalledWith(
            expect.stringContaining("XAUUSD"),
            expect.stringMatching(/\.csv$/),
            "text/csv;charset=utf-8",
        );
        expect(panel.getByText("CSV prepared: 1 trades.")).toBeInTheDocument();
    });

    it("downloads a complete versioned JSON backup", async () => {
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([trade()]));
        localStorage.setItem(STORAGE_KEYS.STRATEGIES, JSON.stringify([strategy()]));
        const { panel } = setup();
        fireEvent.click(panel.getByRole("button", { name: "Download JSON backup" }));
        await panel.findByText("Backup prepared: 1 trades and 1 strategies.");
        const [contents, filename, mime] = vi.mocked(downloadFile).mock.calls[0];
        expect(filename).toMatch(/\.json$/);
        expect(mime).toBe("application/json;charset=utf-8");
        expect(JSON.parse(contents)).toMatchObject({
            format: "trading-journal",
            version: 1,
            trades: [trade()],
            strategies: [strategy()],
            settings: defaultSettings,
        });
    });

    it("previews without writes, then merges and refreshes Redux state immediately", async () => {
        const existing = trade("existing");
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([existing]));
        const { store, panel } = setup();
        choose(JSON.stringify(backup({ trades: [existing, trade("imported")] })));
        await panel.findByText("Import preview");
        expect(panel.getByText("Trades to add").parentElement).toHaveTextContent("1");
        expect(panel.getByText("Trades skipped").parentElement).toHaveTextContent("1");
        expect(panel.getByRole("checkbox")).not.toBeChecked();
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADES)!)).toEqual([existing]);
        expect(store.getState().trades.ids).toEqual([]);
        fireEvent.click(panel.getByRole("button", { name: "Confirm import" }));
        await panel.findByText(/Import completed/);
        expect(store.getState().trades.ids).toHaveLength(2);
        expect(store.getState().trades.entities.imported).toEqual(trade("imported"));
        expect(store.getState().trades.isLoaded).toBe(true);
        expect(store.getState().strategies.items).toEqual([strategy()]);
        expect(store.getState().settings).toEqual(defaultSettings);
        expect(panel.queryByText("Import preview")).not.toBeInTheDocument();
    });

    it("applies optional settings to Redux and persisted storage", async () => {
        const { store, panel } = setup();
        choose(JSON.stringify(backup()));
        await panel.findByText("Import preview");
        fireEvent.click(panel.getByRole("checkbox"));
        fireEvent.click(panel.getByRole("button", { name: "Confirm import" }));
        await panel.findByText(/Import completed/);
        expect(store.getState().settings).toEqual(backup().settings);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS)!)).toEqual(backup().settings);
    });

    it("cancels a preview without persisting anything", async () => {
        const { panel } = setup();
        choose(JSON.stringify(backup()));
        await panel.findByText("Import preview");
        fireEvent.click(panel.getByRole("button", { name: "Cancel import" }));
        expect(panel.queryByText("Import preview")).not.toBeInTheDocument();
        expect(localStorage.length).toBe(0);
    });

    it("shows malformed file errors without an import confirmation", async () => {
        const { panel } = setup();
        choose("{invalid");
        expect(await panel.findByRole("alert")).toHaveTextContent("not valid JSON");
        expect(panel.queryByRole("button", { name: "Confirm import" })).not.toBeInTheDocument();
        expect(localStorage.length).toBe(0);
    });

    it("requires a new preview if the journal changed after selection", async () => {
        const { panel } = setup();
        choose(JSON.stringify(backup()));
        await panel.findByText("Import preview");
        const existing = JSON.stringify([trade("new-other-tab")]);
        localStorage.setItem(STORAGE_KEYS.TRADES, existing);
        fireEvent.click(panel.getByRole("button", { name: "Confirm import" }));
        expect(await panel.findByRole("alert")).toHaveTextContent("Journal data changed");
        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).toBe(existing);
        expect(panel.queryByText("Import preview")).not.toBeInTheDocument();
    });

    it("allows a second preview and skips already restored records", async () => {
        const { panel } = setup();
        choose(JSON.stringify(backup()));
        await panel.findByText("Import preview");
        fireEvent.click(panel.getByRole("button", { name: "Confirm import" }));
        await panel.findByText(/Import completed/);
        choose(JSON.stringify(backup()));
        await panel.findByText("Import preview");
        expect(panel.getByText("Trades to add").parentElement).toHaveTextContent("0");
        expect(panel.getByText("Trades skipped").parentElement).toHaveTextContent("1");
        fireEvent.click(panel.getByRole("button", { name: "Confirm import" }));
        await panel.findByText(/Import completed: 0 trades/);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADES)!)).toHaveLength(1);
    });

    it("disables local data management in remote mode", () => {
        env.apiMode = "remote";
        const { panel } = setup();
        expect(panel.getByText(/available in local mode only/)).toBeInTheDocument();
        expect(panel.getByRole("button", { name: "Export CSV" })).toBeDisabled();
        expect(panel.getByRole("button", { name: "Download JSON backup" })).toBeDisabled();
        expect(panel.getByLabelText("Choose JSON backup")).toBeDisabled();
    });

    it("disables data operations while a request is pending", async () => {
        const { store, panel } = setup();
        store.dispatch(fetchTrades.pending("pending-test", undefined));
        await waitFor(() =>
            expect(panel.getByRole("button", { name: "Export CSV" })).toBeDisabled(),
        );
        expect(panel.getByLabelText("Choose JSON backup")).toBeDisabled();
    });
});
