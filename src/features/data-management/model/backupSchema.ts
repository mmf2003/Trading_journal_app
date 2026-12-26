import { z } from "zod";

import { strategyListSchema } from "../../../entities/strategy/model/strategySchema";
import { calculateTrade } from "../../../entities/trade/lib/calculateTrade";
import {
    tradeRecordSchema,
    tradeListSchema,
} from "../../../entities/trade/model/tradeRecordSchema";
import {
    isScreenshotData,
    MAX_SCREENSHOTS,
} from "../../../entities/trade/screenshots/screenshotFiles";
import type { Trade } from "../../../entities/trade/model/types";

export const BACKUP_FORMAT = "trading-journal";
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;

export const backupSettingsSchema = z
    .object({
        currency: z.enum(["USD", "EUR", "GBP", "USDT"]),
        dateFormat: z.enum(["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"]),
        initialBalance: z.number().nonnegative(),
        notificationsEnabled: z.boolean(),
        compactMode: z.boolean(),
    })
    .strict();

function safeId(id: string): boolean {
    return (
        id.length <= 128 &&
        /^[A-Za-z0-9_-]+$/.test(id) &&
        !Object.hasOwn(Object.prototype, id) &&
        id !== "prototype"
    );
}

function uniqueIds(items: readonly { id: string }[]): boolean {
    return (
        items.every((item) => safeId(item.id)) &&
        new Set(items.map((item) => item.id)).size === items.length
    );
}

export const uniqueTradeList = tradeListSchema.refine(uniqueIds, "Invalid or duplicate trade IDs.");
export const uniqueStrategyList = strategyListSchema.refine(
    uniqueIds,
    "Invalid or duplicate strategy IDs.",
);

const portableTradeSchema = tradeRecordSchema.safeExtend({
    openedAt: z.iso.datetime({ offset: true }),
    closedAt: z.iso.datetime({ offset: true }),
    screenshots: z
        .array(z.string().refine(isScreenshotData, "Invalid or missing screenshot data."))
        .max(MAX_SCREENSHOTS),
});

const backupSchema = z
    .object({
        format: z.literal(BACKUP_FORMAT),
        version: z.literal(BACKUP_VERSION),
        exportedAt: z.iso.datetime(),
        trades: z.array(portableTradeSchema).refine(uniqueIds, "Invalid or duplicate trade IDs."),
        strategies: uniqueStrategyList,
        settings: backupSettingsSchema,
    })
    .strict();

export type JournalBackup = z.infer<typeof backupSchema>;

export function checkBackupSize(bytes: number): void {
    if (bytes > MAX_BACKUP_BYTES) throw new Error("Backup exceeds the 64 MB limit.");
}

export function validateBackup(value: unknown): JournalBackup {
    const parsed = backupSchema.safeParse(value);
    if (!parsed.success) {
        const issue = parsed.error.issues[0];
        throw new Error(`Invalid backup (${issue.path.join(".") || "document"}): ${issue.message}`);
    }

    // Recalculate financial metrics from the raw trade fields. Imported totals are not trusted.
    const trades: Trade[] = parsed.data.trades.map((trade) => {
        const result = tradeRecordSchema.safeParse({
            ...trade,
            ...calculateTrade(trade),
            openedAt: new Date(trade.openedAt).toISOString(),
            closedAt: new Date(trade.closedAt).toISOString(),
        });
        if (!result.success) throw new Error("Invalid calculated trade metrics.");
        return result.data;
    });
    return { ...parsed.data, trades };
}

export function parseBackup(text: string): JournalBackup {
    checkBackupSize(new Blob([text]).size);
    let value: unknown;
    try {
        value = JSON.parse(text.replace(/^\uFEFF/, ""));
    } catch {
        throw new Error("The selected file is not valid JSON.");
    }
    return validateBackup(value);
}

export function serializeBackup(backup: JournalBackup): string {
    const text = JSON.stringify(backup, null, 2);
    checkBackupSize(new Blob([text]).size);
    return text;
}
