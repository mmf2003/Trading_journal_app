import { describe, expect, it } from "vitest";
import { backup, trade, strategy, IMAGE } from "../__tests__/fixtures";
import {
    checkBackupSize,
    MAX_BACKUP_BYTES,
    parseBackup,
    serializeBackup,
    validateBackup,
} from "./backupSchema";

describe("Versioned journal backup schema", () => {
    it("round-trips a valid backup and accepts a UTF-8 BOM", () => {
        const original = backup({ trades: [trade("trade-1", { screenshots: [IMAGE] })] });
        expect(parseBackup("\uFEFF" + serializeBackup(original))).toEqual(original);
    });

    it("accepts an empty journal", () => {
        expect(validateBackup(backup({ trades: [], strategies: [] })).trades).toEqual([]);
    });

    it("rejects malformed JSON", () => {
        expect(() => parseBackup("{oops")).toThrow("not valid JSON");
    });

    it("rejects other formats and unknown versions", () => {
        expect(() => validateBackup({ ...backup(), format: "other" })).toThrow("Invalid backup");
        expect(() => validateBackup({ ...backup(), version: 999 })).toThrow("Invalid backup");
    });

    it("rejects unknown top-level fields", () => {
        expect(() => validateBackup({ ...backup(), password: "secret" })).toThrow("Invalid backup");
    });

    it("rejects invalid settings", () => {
        expect(() =>
            validateBackup({ ...backup(), settings: { ...backup().settings, initialBalance: -1 } }),
        ).toThrow("Invalid backup");
        expect(() =>
            validateBackup({
                ...backup(),
                settings: { ...backup().settings, currency: "INVALID" },
            }),
        ).toThrow("Invalid backup");
    });

    it("rejects repeated trade IDs", () => {
        expect(() => validateBackup(backup({ trades: [trade(), trade()] }))).toThrow(
            "Invalid or duplicate trade IDs",
        );
    });

    it.each(["__proto__", "constructor", "toString", "prototype", "with space", "a".repeat(129)])(
        "rejects unsafe ID %s",
        (id) => {
            expect(() => validateBackup(backup({ trades: [trade(id)] }))).toThrow(
                "Invalid or duplicate trade IDs",
            );
        },
    );

    it("rejects duplicate strategy names or IDs", () => {
        expect(() =>
            validateBackup(backup({ strategies: [strategy(), strategy("strategy-2", " smc ")] })),
        ).toThrow("Duplicate strategy names or IDs");
        expect(() =>
            validateBackup(backup({ strategies: [strategy(), strategy("strategy-1", "Other")] })),
        ).toThrow("Duplicate strategy names or IDs");
    });

    it.each([
        "idb:missing",
        "https://example.com/image.png",
        "data:image/svg+xml;base64,AAAA",
        "data:image/png;base64,?",
    ])("rejects nonportable or invalid image %s", (image) => {
        expect(() =>
            validateBackup(backup({ trades: [trade("trade-1", { screenshots: [image] })] })),
        ).toThrow("Invalid or missing screenshot data");
    });

    it("rejects too many screenshots", () => {
        expect(() =>
            validateBackup(
                backup({ trades: [trade("trade-1", { screenshots: Array(6).fill(IMAGE) })] }),
            ),
        ).toThrow("Invalid backup");
    });

    it("recalculates tampered totals and result", () => {
        const original = trade();
        const restored = validateBackup(
            backup({
                trades: [
                    {
                        ...original,
                        netPnl: -999,
                        grossPnl: 123,
                        result: "loss",
                        durationMinutes: 0,
                    },
                ],
            }),
        ).trades[0];
        expect(restored).toEqual(original);
        expect(restored.netPnl).toBe(144);
    });

    it("normalizes offset datetimes to UTC", () => {
        const restored = validateBackup(
            backup({
                trades: [
                    trade("trade-1", {
                        openedAt: "2026-12-01T11:00:00+03:00",
                        closedAt: "2026-12-01T12:00:00+03:00",
                    }),
                ],
            }),
        ).trades[0];
        expect(restored.openedAt).toBe("2026-12-01T08:00:00.000Z");
        expect(restored.closedAt).toBe("2026-12-01T09:00:00.000Z");
    });

    it("rejects invalid temporal and price constraints", () => {
        expect(() =>
            validateBackup(backup({ trades: [{ ...trade(), closedAt: "2026-11-01T10:00:00Z" }] })),
        ).toThrow("Invalid backup");
        expect(() => validateBackup(backup({ trades: [{ ...trade(), stopLoss: 2700 }] }))).toThrow(
            "Invalid backup",
        );
    });

    it("enforces the backup byte limit", () => {
        expect(() => checkBackupSize(MAX_BACKUP_BYTES)).not.toThrow();
        expect(() => checkBackupSize(MAX_BACKUP_BYTES + 1)).toThrow("64 MB");
    });
});
