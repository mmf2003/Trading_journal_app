import { env } from "../../../shared/config/env";
import { STORAGE_KEYS } from "../../../shared/storage";
import { strategyNameKey, type Strategy } from "../../../entities/strategy/model/strategySchema";
import { isScreenshotData } from "../../../entities/trade/screenshots/screenshotFiles";
import {
    cleanupScreenshots,
    isScreenshotReference,
    screenshotStore,
} from "../../../entities/trade/screenshots/screenshotStore";
import type { Trade } from "../../../entities/trade/model/types";
import type { SettingsState } from "../../settings/model/types";
import {
    BACKUP_FORMAT,
    BACKUP_VERSION,
    backupSettingsSchema,
    checkBackupSize,
    parseBackup,
    uniqueStrategyList,
    uniqueTradeList,
    validateBackup,
    type JournalBackup,
} from "../model/backupSchema";

const keys = [STORAGE_KEYS.TRADES, STORAGE_KEYS.STRATEGIES, STORAGE_KEYS.SETTINGS] as const;
type Key = (typeof keys)[number];
type RawSnapshot = Record<Key, string | null>;

function requireLocal() {
    if (env.apiMode !== "local")
        throw new Error("Backup and restore are available in local mode only.");
}

function rawSnapshot(): RawSnapshot {
    return {
        [STORAGE_KEYS.TRADES]: localStorage.getItem(STORAGE_KEYS.TRADES),
        [STORAGE_KEYS.STRATEGIES]: localStorage.getItem(STORAGE_KEYS.STRATEGIES),
        [STORAGE_KEYS.SETTINGS]: localStorage.getItem(STORAGE_KEYS.SETTINGS),
    };
}

function assertUnchanged(before: RawSnapshot) {
    const after = rawSnapshot();
    if (keys.some((key) => after[key] !== before[key])) {
        throw new Error("Journal data changed. Review the backup again and retry.");
    }
}

function readSnapshot(fallbackSettings: SettingsState) {
    const raw = rawSnapshot();
    try {
        const rawTrades: unknown = JSON.parse(raw[STORAGE_KEYS.TRADES] ?? "[]");
        const rawStrategies: unknown = JSON.parse(raw[STORAGE_KEYS.STRATEGIES] ?? "[]");
        const trades = uniqueTradeList.parse(rawTrades);
        const strategies = uniqueStrategyList.parse(rawStrategies);
        const rawSettings = raw[STORAGE_KEYS.SETTINGS];
        const settings = backupSettingsSchema.parse(
            rawSettings === null ? fallbackSettings : JSON.parse(rawSettings),
        );
        return {
            raw,
            trades,
            strategies,
            settings,
            rawTrades: rawTrades as unknown[],
            rawStrategies: rawStrategies as unknown[],
        };
    } catch {
        throw new Error("Existing journal data is invalid. No data was changed.");
    }
}

export function readTradesForCsv(): Trade[] {
    requireLocal();
    try {
        return uniqueTradeList.parse(JSON.parse(localStorage.getItem(STORAGE_KEYS.TRADES) ?? "[]"));
    } catch {
        throw new Error("Existing trade data is invalid.");
    }
}

export async function createJournalBackup(fallbackSettings: SettingsState): Promise<JournalBackup> {
    requireLocal();
    const current = readSnapshot(fallbackSettings);
    const trades: Trade[] = [];
    let imageBytes = 0;
    // Read each referenced image. Never export dangling references or silently omit screenshots.
    for (const trade of current.trades) {
        const screenshots: string[] = [];
        for (const image of trade.screenshots) {
            const data = isScreenshotReference(image) ? await screenshotStore.read(image) : image;
            if (data === null || !isScreenshotData(data)) {
                throw new Error(
                    `A screenshot is missing or invalid for trade ${trade.id}. Backup was not created.`,
                );
            }
            imageBytes += data.length;
            checkBackupSize(imageBytes);
            screenshots.push(data);
        }
        trades.push({ ...trade, screenshots });
    }
    assertUnchanged(current.raw);
    return validateBackup({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        trades,
        strategies: current.strategies,
        settings: current.settings,
    });
}

export type ImportPlan = {
    backup: JournalBackup;
    expected: RawSnapshot;
    tradesToAdd: Trade[];
    strategiesToAdd: Strategy[];
    skippedTrades: number;
    skippedStrategies: number;
    screenshotsToAdd: number;
};

export function prepareJournalImport(text: string, fallbackSettings: SettingsState): ImportPlan {
    requireLocal();
    const backup = parseBackup(text);
    const current = readSnapshot(fallbackSettings);
    const tradeIds = new Set(current.trades.map((trade) => trade.id));
    const strategyIds = new Set(current.strategies.map((strategy) => strategy.id));
    const strategyNames = new Set(
        current.strategies.map((strategy) => strategyNameKey(strategy.name)),
    );
    const tradesToAdd = backup.trades.filter((trade) => !tradeIds.has(trade.id));
    const strategiesToAdd = backup.strategies.filter(
        (strategy) =>
            !strategyIds.has(strategy.id) && !strategyNames.has(strategyNameKey(strategy.name)),
    );
    return {
        backup,
        expected: current.raw,
        tradesToAdd,
        strategiesToAdd,
        skippedTrades: backup.trades.length - tradesToAdd.length,
        skippedStrategies: backup.strategies.length - strategiesToAdd.length,
        screenshotsToAdd: tradesToAdd.reduce((count, trade) => count + trade.screenshots.length, 0),
    };
}

export async function restoreJournal(
    plan: ImportPlan,
    fallbackSettings: SettingsState,
    restoreSettings: boolean,
    canCommit: () => boolean = () => true,
) {
    requireLocal();
    assertUnchanged(plan.expected);
    if (!canCommit()) throw new Error("Wait until other journal operations finish.");
    const current = readSnapshot(fallbackSettings);
    const entries: { reference: string; data: string }[] = [];
    const addedTrades = plan.tradesToAdd.map((trade) => ({
        ...trade,
        screenshots: trade.screenshots.map((data) => {
            const reference = `idb:${crypto.randomUUID()}`;
            entries.push({ reference, data });
            return reference;
        }),
    }));
    const trades = [...current.trades, ...addedTrades];
    const strategies = [...current.strategies, ...plan.strategiesToAdd];

    const settings = restoreSettings ? plan.backup.settings : null;
    const changes: [Key, string][] = [];
    if (addedTrades.length)
        changes.push([STORAGE_KEYS.TRADES, JSON.stringify([...current.rawTrades, ...addedTrades])]);
    if (plan.strategiesToAdd.length)
        changes.push([
            STORAGE_KEYS.STRATEGIES,
            JSON.stringify([...current.rawStrategies, ...plan.strategiesToAdd]),
        ]);
    if (settings) changes.push([STORAGE_KEYS.SETTINGS, JSON.stringify(settings)]);

    // Stage images in one IndexedDB transaction, then commit metadata.
    // A failed image transaction must leave all three metadata keys untouched.
    if (entries.length) await screenshotStore.save(entries);
    const written: Key[] = [];
    let rollbackFailed = false;
    try {
        assertUnchanged(plan.expected);
        if (!canCommit()) throw new Error("Wait until other journal operations finish.");
        for (const [key, value] of changes) {
            localStorage.setItem(key, value);
            written.push(key);
        }
    } catch (error) {
        for (const key of written.reverse()) {
            try {
                const previous = current.raw[key];
                if (previous === null) localStorage.removeItem(key);
                else localStorage.setItem(key, previous);
            } catch {
                rollbackFailed = true;
            }
        }
        if (rollbackFailed) {
            // Some metadata may reference the staged images. Do not remove them.
            throw new Error(
                "Import failed and storage rollback was incomplete. Keep the backup, reload the journal and verify its records before retrying.",
                { cause: error },
            );
        }
        await cleanupScreenshots(entries.map(({ reference }) => reference));
        throw error instanceof Error ? error : new Error("Unable to restore journal data.");
    }

    return { trades, strategies, settings };
}
