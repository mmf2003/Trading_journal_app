import { calculateTrade } from "../../../entities/trade/lib/calculateTrade";
import type { Trade, TradeFormValues } from "../../../entities/trade/model/types";
import type { Strategy } from "../../../entities/strategy/model/strategySchema";
import type { SettingsState } from "../../settings/model/types";
import { BACKUP_FORMAT, BACKUP_VERSION, type JournalBackup } from "../model/backupSchema";

export const IMAGE =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j4n8AAAAASUVORK5CYII=";
const timestamp = "2026-12-01T10:00:00.000Z";

export const defaultSettings: SettingsState = {
    currency: "USD",
    dateFormat: "DD/MM/YYYY",
    initialBalance: 10000,
    notificationsEnabled: true,
    compactMode: false,
};

export function trade(id = "trade-1", changes: Partial<Trade> = {}): Trade {
    const values: TradeFormValues = {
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
        strategy: "SMC",
        ...changes,
    };
    return {
        ...values,
        ...calculateTrade(values),
        id,
        accountId: "default-account",
        accountCurrency: "USD",
        screenshots: [],
        createdAt: timestamp,
        updatedAt: timestamp,
        ...changes,
    };
}

export function strategy(id = "strategy-1", name = "SMC"): Strategy {
    return {
        id,
        name,
        description: "Setup notes",
        entryRules: "Confirm setup",
        exitRules: "Follow plan",
        checklist: ["Check risk"],
        createdAt: timestamp,
        updatedAt: timestamp,
    };
}

export function backup(changes: Partial<JournalBackup> = {}): JournalBackup {
    return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: timestamp,
        trades: [trade()],
        strategies: [strategy()],
        settings: { ...defaultSettings, currency: "EUR", compactMode: true },
        ...changes,
    };
}
