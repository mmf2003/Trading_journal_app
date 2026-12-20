import { configureStore } from "@reduxjs/toolkit";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { STORAGE_KEYS } from "../../../shared/storage";

import { tradesReducer } from "./tradesSlice";

import { addTrade, editTrade, fetchTrades, removeTrade } from "./tradesThunks";

import type { CreateTradeInput } from "./types";

vi.mock("../../../shared/config/env", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../../shared/config/env")>();

    return {
        ...original,

        env: {
            ...original.env,

            apiMode: "local",

            mockDelay: 1,
        },
    };
});

const input: CreateTradeInput = {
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
};

const makeStore = () =>
    configureStore({
        reducer: {
            trades: tradesReducer,
        },
    });

describe("Trades store and local API", () => {
    let store: ReturnType<typeof makeStore>;

    const data = new Map<string, string>();

    const mockStorage = {
        getItem: vi.fn((key: string) => data.get(key) ?? null),

        setItem: vi.fn((key: string, value: string) => {
            data.set(key, value);
        }),
    };

    beforeEach(() => {
        data.clear();

        vi.clearAllMocks();

        vi.stubGlobal("localStorage", mockStorage);

        store = makeStore();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("loads an empty journal", async () => {
        expect(store.getState().trades.status).toBe("idle");

        await store.dispatch(fetchTrades()).unwrap();

        expect(store.getState().trades).toMatchObject({
            ids: [],
            status: "succeeded",
            isLoaded: true,
        });
    });

    it("tracks a pending request", async () => {
        const request = store.dispatch(fetchTrades());

        expect(store.getState().trades.status).toBe("loading");

        await request.unwrap();

        expect(store.getState().trades.status).toBe("succeeded");
    });

    it("adds a trade and persists it", async () => {
        const trade = await store.dispatch(addTrade(input)).unwrap();

        expect(trade.netPnl).toBe(144);

        expect(store.getState().trades.entities[trade.id]).toEqual(trade);

        expect(JSON.parse(data.get(STORAGE_KEYS.TRADES)!)).toContainEqual(trade);
    });

    it("restores trades in a new store", async () => {
        const trade = await store.dispatch(addTrade(input)).unwrap();

        const newStore = makeStore();

        await newStore.dispatch(fetchTrades()).unwrap();

        expect(newStore.getState().trades.entities[trade.id]).toEqual(trade);
    });

    it("updates a trade and recalculates its result", async () => {
        const trade = await store.dispatch(addTrade(input)).unwrap();

        const updated = await store
            .dispatch(
                editTrade({
                    id: trade.id,

                    changes: {
                        exitPrice: 2640,
                    },
                }),
            )
            .unwrap();

        expect(updated.id).toBe(trade.id);

        expect(updated.createdAt).toBe(trade.createdAt);

        expect(updated.netPnl).toBe(-106);

        expect(updated.result).toBe("loss");

        expect(store.getState().trades.entities[trade.id]).toEqual(updated);
    });

    it("deletes a trade from Redux and storage", async () => {
        const trade = await store.dispatch(addTrade(input)).unwrap();

        await store.dispatch(removeTrade(trade.id)).unwrap();

        expect(store.getState().trades.ids).toHaveLength(0);

        expect(JSON.parse(data.get(STORAGE_KEYS.TRADES)!)).toEqual([]);
    });

    it("rejects invalid trade data", async () => {
        const result = await store.dispatch(
            addTrade({
                ...input,

                positionSize: -1,
            }),
        );

        expect(addTrade.rejected.match(result)).toBe(true);

        expect(store.getState().trades.status).toBe("failed");

        expect(data.has(STORAGE_KEYS.TRADES)).toBe(false);
    });

    it("rejects an invalid update without changing stored data", async () => {
        const trade = await store.dispatch(addTrade(input)).unwrap();

        const before = data.get(STORAGE_KEYS.TRADES);

        const result = await store.dispatch(
            editTrade({
                id: trade.id,

                changes: {
                    stopLoss: 2700,
                },
            }),
        );

        expect(editTrade.rejected.match(result)).toBe(true);

        expect(data.get(STORAGE_KEYS.TRADES)).toBe(before);
    });

    it("rejects deleting a missing trade", async () => {
        const result = await store.dispatch(removeTrade("missing"));

        expect(removeTrade.rejected.match(result)).toBe(true);

        expect(store.getState().trades.error).toBe("Trade not found.");
    });

    it("prevents overwriting corrupted storage", async () => {
        data.set(STORAGE_KEYS.TRADES, "{invalid json");

        const result = await store.dispatch(addTrade(input));

        expect(addTrade.rejected.match(result)).toBe(true);

        expect(data.get(STORAGE_KEYS.TRADES)).toBe("{invalid json");
    });

    it("rejects overlapping operations", async () => {
        const first = store.dispatch(fetchTrades());

        const second = await store.dispatch(addTrade(input));

        expect(addTrade.rejected.match(second)).toBe(true);

        await first.unwrap();

        expect(store.getState().trades.status).toBe("succeeded");

        expect(store.getState().trades.ids).toHaveLength(0);
    });
});
