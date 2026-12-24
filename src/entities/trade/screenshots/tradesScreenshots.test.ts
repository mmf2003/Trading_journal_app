// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tradesApi } from "../api/tradesApi";
import type { CreateTradeInput, Trade } from "../model/types";
import { STORAGE_KEYS } from "../../../shared/storage";
import { screenshotStore } from "./screenshotStore";

vi.mock("../../../shared/config/env", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../../shared/config/env")>();
    return { ...original, env: { ...original.env, apiMode: "local", mockDelay: 1 } };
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
const first = "data:image/webp;base64,YWJj";
const second = "data:image/png;base64,ZGVm";
const images = new Map<string, string>();
const stored = (): Trade[] => JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADES) ?? "[]");

beforeEach(() => {
    localStorage.clear();
    images.clear();
    vi.spyOn(screenshotStore, "save").mockImplementation(async (entries) => {
        entries.forEach(({ reference, data }) => images.set(reference, data));
    });
    vi.spyOn(screenshotStore, "read").mockImplementation(
        async (reference) => images.get(reference) ?? null,
    );
    vi.spyOn(screenshotStore, "remove").mockImplementation(async (references) => {
        references.forEach((reference) => images.delete(reference));
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("Trade screenshot persistence", () => {
    it("stores references rather than image data in trade metadata", async () => {
        const trade = await tradesApi.create({ ...input, screenshots: [first, second] });
        expect(trade.screenshots).toHaveLength(2);
        expect(trade.screenshots.every((reference) => reference.startsWith("idb:"))).toBe(true);
        expect(stored()[0]).toEqual(trade);
        expect(localStorage.getItem(STORAGE_KEYS.TRADES)).not.toContain("base64");
        expect(await screenshotStore.read(trade.screenshots[0])).toBe(first);
        expect((await tradesApi.getAll())[0]).toEqual(trade);
    });

    it("replaces and removes images on a successful edit", async () => {
        const trade = await tradesApi.create({ ...input, screenshots: [first] });
        const updated = await tradesApi.update({
            id: trade.id,
            changes: { screenshots: [second] },
        });
        expect(updated.screenshots[0]).not.toBe(trade.screenshots[0]);
        expect(images.has(trade.screenshots[0])).toBe(false);
        expect(images.get(updated.screenshots[0])).toBe(second);
    });

    it("preserves existing image references on a normal edit", async () => {
        const trade = await tradesApi.create({ ...input, screenshots: [first] });
        const updated = await tradesApi.update({ id: trade.id, changes: { notes: "Reviewed" } });
        expect(updated.screenshots).toEqual(trade.screenshots);
        expect(images.size).toBe(1);
    });

    it("deletes images along with their trade", async () => {
        const trade = await tradesApi.create({ ...input, screenshots: [first] });
        await tradesApi.remove(trade.id);
        expect(images.size).toBe(0);
        expect(stored()).toEqual([]);
    });

    it("rejects more than five screenshots", async () => {
        await expect(
            tradesApi.create({ ...input, screenshots: Array(6).fill(first) }),
        ).rejects.toThrow();
        expect(images.size).toBe(0);
        expect(stored()).toEqual([]);
    });

    it("rejects unknown image references", async () => {
        await expect(tradesApi.create({ ...input, screenshots: ["idb:unknown"] })).rejects.toThrow(
            "Invalid trade screenshot",
        );
        expect(images.size).toBe(0);
    });

    it("does not modify trade storage when image storage fails", async () => {
        vi.mocked(screenshotStore.save).mockRejectedValueOnce(
            new Error("Image storage unavailable"),
        );
        await expect(tradesApi.create({ ...input, screenshots: [first] })).rejects.toThrow(
            "Image storage unavailable",
        );
        expect(stored()).toEqual([]);
    });

    it("rolls back new images when localStorage fails", async () => {
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("Quota exceeded");
        });
        vi.spyOn(console, "error").mockImplementation(() => {});
        await expect(tradesApi.create({ ...input, screenshots: [first] })).rejects.toThrow(
            "Unable to save trades",
        );
        expect(images.size).toBe(0);
        expect(stored()).toEqual([]);
    });

    it("preserves original images and metadata when editing fails", async () => {
        const original = await tradesApi.create({ ...input, screenshots: [first] });
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("Quota exceeded");
        });
        vi.spyOn(console, "error").mockImplementation(() => {});
        await expect(
            tradesApi.update({ id: original.id, changes: { screenshots: [second] } }),
        ).rejects.toThrow("Unable to save trades");
        expect(stored()[0]).toEqual(original);
        expect([...images.values()]).toEqual([first]);
    });

    it("does not delete original images if deleting trade metadata fails", async () => {
        const original = await tradesApi.create({ ...input, screenshots: [first] });
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("Quota exceeded");
        });
        vi.spyOn(console, "error").mockImplementation(() => {});
        await expect(tradesApi.remove(original.id)).rejects.toThrow("Unable to save trades");
        expect(images.size).toBe(1);
        expect(stored()[0]).toEqual(original);
    });
});
