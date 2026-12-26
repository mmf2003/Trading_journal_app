// @vitest-environment jsdom

import { configureStore } from "@reduxjs/toolkit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { STORAGE_KEYS } from "../../../shared/storage";
import { strategiesReducer } from "../model/strategiesSlice";

import {
    addStrategy,
    editStrategy,
    fetchStrategies,
    removeStrategy,
} from "../model/strategiesThunks";

import { type StrategyFields, type StrategyInput } from "../model/strategySchema";

import { strategiesApi } from "./strategiesApi";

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

const fields: StrategyFields = {
    description: "Recorded playbook",
    entryRules: "Confirm setup",
    exitRules: "Follow plan",
    checklist: ["Check risk", "Confirm setup"],
};

const input: StrategyInput = {
    ...fields,
    name: "SMC",
};

beforeEach(() => localStorage.clear());

afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("Strategy local API and Redux", () => {
    it("reads an empty library without creating storage", async () => {
        expect(await strategiesApi.getAll()).toEqual([]);

        expect(localStorage.getItem(STORAGE_KEYS.STRATEGIES)).toBeNull();
    });

    it("creates and persists normalized strategy data and metadata", async () => {
        const item = await strategiesApi.create({
            ...input,
            name: "  Price   Action ",
            description: " Notes ",
        });

        expect(item).toMatchObject({
            name: "Price Action",
            description: "Notes",
            checklist: fields.checklist,
        });

        expect(item.id).toBeTruthy();
        expect(item.createdAt).toBe(item.updatedAt);

        expect(await strategiesApi.getAll()).toEqual([item]);
    });

    it("rejects duplicate normalized names without overwriting existing items", async () => {
        await strategiesApi.create({
            ...input,
            name: "Price Action",
        });

        const before = localStorage.getItem(STORAGE_KEYS.STRATEGIES);

        await expect(
            strategiesApi.create({
                ...input,
                name: " price   action ",
            }),
        ).rejects.toMatchObject({
            status: 409,
            code: "DUPLICATE_NAME",
        });

        expect(localStorage.getItem(STORAGE_KEYS.STRATEGIES)).toBe(before);
    });

    it("rejects a blank or overlong strategy name", async () => {
        await expect(
            strategiesApi.create({
                ...input,
                name: " ",
            }),
        ).rejects.toMatchObject({
            status: 400,
        });

        await expect(
            strategiesApi.create({
                ...input,
                name: "x".repeat(101),
            }),
        ).rejects.toMatchObject({
            status: 400,
        });

        expect(await strategiesApi.getAll()).toEqual([]);
    });

    it("rejects duplicate and excessive checklist items", async () => {
        await expect(
            strategiesApi.create({
                ...input,
                checklist: ["Check trend", " check   trend "],
            }),
        ).rejects.toMatchObject({
            status: 400,
        });

        await expect(
            strategiesApi.create({
                ...input,
                checklist: Array.from({ length: 26 }, (_, i) => String(i)),
            }),
        ).rejects.toMatchObject({
            status: 400,
        });

        await expect(
            strategiesApi.create({
                ...input,
                checklist: ["x".repeat(181)],
            }),
        ).rejects.toMatchObject({
            status: 400,
        });
    });

    it("updates rules and checklist while preserving ID and immutable name", async () => {
        const item = await strategiesApi.create(input);

        const updated = await strategiesApi.update({
            id: item.id,
            changes: {
                ...fields,
                description: "Edited",
                checklist: ["New item"],
            },
        });

        expect(updated).toMatchObject({
            id: item.id,
            name: item.name,
            createdAt: item.createdAt,
            description: "Edited",
            checklist: ["New item"],
        });

        expect(await strategiesApi.getAll()).toEqual([updated]);
    });

    it("rejects an attempted rename in the update payload", async () => {
        const item = await strategiesApi.create(input);

        const changes = {
            ...fields,
            name: "Renamed",
        };

        await expect(
            strategiesApi.update({
                id: item.id,
                changes,
            }),
        ).rejects.toMatchObject({
            status: 400,
        });

        expect((await strategiesApi.getAll())[0].name).toBe("SMC");
    });

    it("rejects unknown IDs", async () => {
        await expect(
            strategiesApi.update({
                id: "missing",
                changes: fields,
            }),
        ).rejects.toMatchObject({
            status: 404,
        });

        await expect(strategiesApi.remove("missing")).rejects.toMatchObject({
            status: 404,
        });
    });

    it("deletes a playbook without touching persisted trade history", async () => {
        const item = await strategiesApi.create(input);

        const history = JSON.stringify([
            {
                id: "historical-trade",
                strategy: "SMC",
            },
        ]);

        localStorage.setItem(STORAGE_KEYS.TRADES, history);

        expect(await strategiesApi.remove(item.id)).toBe(item.id);

        expect(await strategiesApi.getAll()).toEqual([]);

        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).toBe(history);
    });

    it("fails closed on corrupt storage without replacing it", async () => {
        localStorage.setItem(STORAGE_KEYS.STRATEGIES, "not json");

        await expect(strategiesApi.getAll()).rejects.toMatchObject({
            code: "INVALID_STORAGE",
        });

        await expect(strategiesApi.create(input)).rejects.toMatchObject({
            code: "INVALID_STORAGE",
        });

        expect(localStorage.getItem(STORAGE_KEYS.STRATEGIES)).toBe("not json");
    });

    it("rejects stored duplicate names or IDs", async () => {
        const item = await strategiesApi.create(input);

        localStorage.setItem(
            STORAGE_KEYS.STRATEGIES,
            JSON.stringify([
                item,
                {
                    ...item,
                    id: "other",
                    name: " smc ",
                },
            ]),
        );

        await expect(strategiesApi.getAll()).rejects.toMatchObject({
            code: "INVALID_STORAGE",
        });

        localStorage.setItem(
            STORAGE_KEYS.STRATEGIES,
            JSON.stringify([
                item,
                {
                    ...item,
                    name: "Other",
                },
            ]),
        );

        await expect(strategiesApi.getAll()).rejects.toMatchObject({
            code: "INVALID_STORAGE",
        });
    });

    it("reports storage errors instead of pretending a write succeeded", async () => {
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("Quota exceeded");
        });

        vi.spyOn(console, "error").mockImplementation(() => {});

        await expect(strategiesApi.create(input)).rejects.toMatchObject({
            code: "STORAGE_ERROR",
        });

        expect(localStorage.getItem(STORAGE_KEYS.STRATEGIES)).toBeNull();
    });

    it("loads, adds, edits and removes items through async thunks", async () => {
        const store = configureStore({
            reducer: {
                strategies: strategiesReducer,
            },
        });

        await store.dispatch(fetchStrategies()).unwrap();

        expect(store.getState().strategies.isLoaded).toBe(true);

        const created = await store.dispatch(addStrategy(input)).unwrap();

        await store
            .dispatch(
                editStrategy({
                    id: created.id,
                    changes: {
                        ...fields,
                        entryRules: "Updated rules",
                    },
                }),
            )
            .unwrap();

        expect(store.getState().strategies.items[0].entryRules).toBe("Updated rules");

        await store.dispatch(removeStrategy(created.id)).unwrap();

        expect(store.getState().strategies.items).toEqual([]);

        expect(store.getState().strategies.status).toBe("succeeded");
    });

    it("guards against writes before loading and simultaneous mutations", async () => {
        const store = configureStore({
            reducer: {
                strategies: strategiesReducer,
            },
        });

        const premature = await store.dispatch(addStrategy(input));

        expect(addStrategy.rejected.match(premature)).toBe(true);

        await store.dispatch(fetchStrategies()).unwrap();

        const first = store.dispatch(addStrategy(input));

        const second = await store.dispatch(
            addStrategy({
                ...input,
                name: "Other",
            }),
        );

        expect(addStrategy.rejected.match(second)).toBe(true);

        await first.unwrap();

        expect(store.getState().strategies.items).toHaveLength(1);
    });

    it("keeps existing strategies in Redux after rejection and allows a successful retry", async () => {
        const store = configureStore({
            reducer: {
                strategies: strategiesReducer,
            },
        });

        await store.dispatch(fetchStrategies()).unwrap();

        await store.dispatch(addStrategy(input)).unwrap();

        await expect(store.dispatch(addStrategy(input)).unwrap()).rejects.toBe(
            "A strategy with this name already exists.",
        );

        expect(store.getState().strategies).toMatchObject({
            status: "failed",
            isLoaded: true,
            items: [{ name: "SMC" }],
        });

        await store.dispatch(fetchStrategies()).unwrap();

        expect(store.getState().strategies).toMatchObject({
            status: "succeeded",
            error: null,
        });
    });
});
