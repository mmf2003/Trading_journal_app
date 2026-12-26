// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../../../shared/config/env";
import { STORAGE_KEYS } from "../../../shared/storage";
import { screenshotStore } from "../../../entities/trade/screenshots/screenshotStore";
import { backup, defaultSettings, IMAGE, strategy, trade } from "../__tests__/fixtures";
import {
    createJournalBackup,
    prepareJournalImport,
    readTradesForCsv,
    restoreJournal,
} from "./journalBackup";

function snapshot() {
    return [STORAGE_KEYS.TRADES, STORAGE_KEYS.STRATEGIES, STORAGE_KEYS.SETTINGS].map((key) =>
        localStorage.getItem(key),
    );
}

function seed() {
    localStorage.setItem(
        STORAGE_KEYS.TRADES,
        JSON.stringify([trade("trade-existing", { screenshots: ["idb:old"] })]),
    );
    localStorage.setItem(
        STORAGE_KEYS.STRATEGIES,
        JSON.stringify([strategy("strategy-existing", "Existing")]),
    );
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(defaultSettings));
}
const plan = (value = backup()) => prepareJournalImport(JSON.stringify(value), defaultSettings);

describe("Safe journal backup and restore", () => {
    beforeEach(() => {
        localStorage.clear();
        env.apiMode = "local";
    });
    afterEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
        env.apiMode = "local";
    });

    it("exports trades from their durable storage without depending on strategies", () => {
        const item = trade();
        localStorage.setItem(STORAGE_KEYS.TRADES, JSON.stringify([item]));
        localStorage.setItem(STORAGE_KEYS.STRATEGIES, "bad data");
        expect(readTradesForCsv()).toEqual([item]);
    });

    it("creates a full portable backup without altering metadata", async () => {
        seed();
        const read = vi.spyOn(screenshotStore, "read").mockResolvedValue(IMAGE);
        const prior = snapshot();
        const result = await createJournalBackup(defaultSettings);
        expect(read).toHaveBeenCalledWith("idb:old");
        expect(result.trades[0].screenshots).toEqual([IMAGE]);
        expect(result.strategies).toEqual([strategy("strategy-existing", "Existing")]);
        expect(result.settings).toEqual(defaultSettings);
        expect(snapshot()).toEqual(prior);
    });

    it("exports legacy inline screenshots, without reading IndexedDB", async () => {
        localStorage.setItem(
            STORAGE_KEYS.TRADES,
            JSON.stringify([trade("legacy", { screenshots: [IMAGE] })]),
        );
        const read = vi.spyOn(screenshotStore, "read");
        expect((await createJournalBackup(defaultSettings)).trades[0].screenshots).toEqual([IMAGE]);
        expect(read).not.toHaveBeenCalled();
    });

    it("aborts backup when a referenced image is missing", async () => {
        seed();
        vi.spyOn(screenshotStore, "read").mockResolvedValue(null);
        const prior = snapshot();
        await expect(createJournalBackup(defaultSettings)).rejects.toThrow("screenshot is missing");
        expect(snapshot()).toEqual(prior);
    });

    it("refuses corrupt existing storage rather than overwriting it", async () => {
        localStorage.setItem(STORAGE_KEYS.TRADES, "broken");
        const prior = snapshot();
        expect(() => readTradesForCsv()).toThrow("Existing trade data is invalid");
        expect(() => plan()).toThrow("Existing journal data is invalid");
        await expect(createJournalBackup(defaultSettings)).rejects.toThrow(
            "Existing journal data is invalid",
        );
        expect(snapshot()).toEqual(prior);
    });

    it("previews without changing storage and skips conflicting IDs or strategy names", () => {
        seed();
        const prior = snapshot();
        const prepared = plan(
            backup({
                trades: [trade("trade-existing"), trade("trade-new", { screenshots: [IMAGE] })],
                strategies: [
                    strategy("strategy-existing", "Other"),
                    strategy("different-id", " EXISTING "),
                    strategy("strategy-new", "New"),
                ],
            }),
        );
        expect(prepared.tradesToAdd.map((item) => item.id)).toEqual(["trade-new"]);
        expect(prepared.strategiesToAdd.map((item) => item.id)).toEqual(["strategy-new"]);
        expect(prepared).toMatchObject({
            skippedTrades: 1,
            skippedStrategies: 2,
            screenshotsToAdd: 1,
        });
        expect(snapshot()).toEqual(prior);
    });

    it("merges new records, preserves existing records and remaps image references", async () => {
        seed();
        const imageMap = new Map([["idb:old", IMAGE]]);
        const save = vi.spyOn(screenshotStore, "save").mockImplementation(async (entries) => {
            entries.forEach(({ reference, data }) => imageMap.set(reference, data));
        });
        vi.spyOn(screenshotStore, "read").mockImplementation(
            async (reference) => imageMap.get(reference) ?? null,
        );
        const incoming = backup({
            trades: [
                trade("trade-existing", { notes: "different" }),
                trade("trade-new", { screenshots: [IMAGE] }),
            ],
        });
        const result = await restoreJournal(plan(incoming), defaultSettings, false);
        expect(result.settings).toBeNull();
        expect(result.trades[0]).toEqual(trade("trade-existing", { screenshots: ["idb:old"] }));
        const newRef = result.trades[1].screenshots[0];
        expect(newRef).toMatch(/^idb:/);
        expect(newRef).not.toBe("idb:old");
        expect(save).toHaveBeenCalledWith([{ reference: newRef, data: IMAGE }]);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADES)!)).toEqual(result.trades);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.STRATEGIES)!)).toEqual(
            result.strategies,
        );
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS)!)).toEqual(defaultSettings);
        expect((await createJournalBackup(defaultSettings)).trades[1].screenshots).toEqual([IMAGE]);
        const repeat = plan(incoming);
        expect(repeat).toMatchObject({
            skippedTrades: 2,
            skippedStrategies: 1,
            screenshotsToAdd: 0,
        });
        const prior = snapshot();
        await restoreJournal(repeat, defaultSettings, false);
        expect(snapshot()).toEqual(prior);
        expect(save).toHaveBeenCalledTimes(1);
    });

    it("restores settings only if explicitly requested", async () => {
        seed();
        const existing = snapshot();
        const result = await restoreJournal(plan(), defaultSettings, true);
        expect(result.settings).toEqual(backup().settings);
        expect(snapshot()[2]).toBe(JSON.stringify(backup().settings));
        expect(snapshot()[2]).not.toBe(existing[2]);
    });

    it("rejects a stale preview before staging any images", async () => {
        const prepared = plan(backup({ trades: [trade("trade-1", { screenshots: [IMAGE] })] }));
        const save = vi.spyOn(screenshotStore, "save");
        seed();
        const prior = snapshot();
        await expect(restoreJournal(prepared, defaultSettings, true)).rejects.toThrow(
            "Journal data changed",
        );
        expect(save).not.toHaveBeenCalled();
        expect(snapshot()).toEqual(prior);
    });

    it("rejects a concurrent edit during image staging and cleans staged images", async () => {
        const prepared = plan(backup({ trades: [trade("trade-1", { screenshots: [IMAGE] })] }));
        const save = vi.spyOn(screenshotStore, "save").mockImplementation(async () => {
            seed();
        });
        const remove = vi.spyOn(screenshotStore, "remove").mockResolvedValue();
        await expect(restoreJournal(prepared, defaultSettings, true)).rejects.toThrow(
            "Journal data changed",
        );
        expect(remove).toHaveBeenCalledWith(
            save.mock.calls[0][0].map(({ reference }) => reference),
        );
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADES)!)[0].id).toBe("trade-existing");
    });

    it("does not alter metadata if the IndexedDB transaction fails", async () => {
        seed();
        const prior = snapshot();
        vi.spyOn(screenshotStore, "save").mockRejectedValue(new Error("Image quota exceeded"));
        await expect(
            restoreJournal(
                plan(backup({ trades: [trade("trade-1", { screenshots: [IMAGE] })] })),
                defaultSettings,
                true,
            ),
        ).rejects.toThrow("Image quota exceeded");
        expect(snapshot()).toEqual(prior);
    });

    it("rolls back metadata and removes staged images if a metadata write fails", async () => {
        seed();
        const prior = snapshot();
        const save = vi.spyOn(screenshotStore, "save").mockResolvedValue();
        const remove = vi.spyOn(screenshotStore, "remove").mockResolvedValue();
        const original = Storage.prototype.setItem;
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
            this: Storage,
            key,
            value,
        ) {
            if (key === STORAGE_KEYS.STRATEGIES) throw new Error("Quota exceeded");
            original.call(this, key, value);
        });
        await expect(
            restoreJournal(
                plan(backup({ trades: [trade("trade-1", { screenshots: [IMAGE] })] })),
                defaultSettings,
                true,
            ),
        ).rejects.toThrow("Quota exceeded");
        expect(snapshot()).toEqual(prior);
        expect(remove).toHaveBeenCalledWith(
            save.mock.calls[0][0].map(({ reference }) => reference),
        );
    });

    it("does not delete potentially referenced images if rollback itself fails", async () => {
        seed();
        vi.spyOn(screenshotStore, "save").mockResolvedValue();
        const remove = vi.spyOn(screenshotStore, "remove").mockResolvedValue();
        const original = Storage.prototype.setItem;
        let writes = 0;
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
            this: Storage,
            key,
            value,
        ) {
            if (++writes > 1) throw new Error("Quota exceeded");
            original.call(this, key, value);
        });
        await expect(
            restoreJournal(
                plan(backup({ trades: [trade("trade-1", { screenshots: [IMAGE] })] })),
                defaultSettings,
                true,
            ),
        ).rejects.toThrow("rollback was incomplete");
        expect(remove).not.toHaveBeenCalled();
    });

    it("blocks a restore while other operations are active", async () => {
        const prior = snapshot();
        await expect(restoreJournal(plan(), defaultSettings, false, () => false)).rejects.toThrow(
            "Wait until other journal operations finish",
        );
        expect(snapshot()).toEqual(prior);
    });

    it("refuses local backup operations in remote mode", async () => {
        const prepared = plan();
        env.apiMode = "remote";
        expect(() => readTradesForCsv()).toThrow("local mode only");
        expect(() => plan()).toThrow("local mode only");
        await expect(createJournalBackup(defaultSettings)).rejects.toThrow("local mode only");
        await expect(restoreJournal(prepared, defaultSettings, false)).rejects.toThrow(
            "local mode only",
        );
    });
});
