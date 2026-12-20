import { storage, STORAGE_KEYS } from "../../../shared/storage";

import type { SettingsState } from "./types";

export function loadSettings(): SettingsState | undefined {
    const settings = storage.get<Partial<SettingsState> | null>(STORAGE_KEYS.SETTINGS, null);

    if (!settings || typeof settings !== "object") {
        return undefined;
    }

    const validCurrencies = ["USD", "EUR", "GBP", "USDT"];

    const validDateFormats = ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"];

    return {
        currency:
            settings.currency && validCurrencies.includes(settings.currency)
                ? settings.currency
                : "USD",

        dateFormat:
            settings.dateFormat && validDateFormats.includes(settings.dateFormat)
                ? settings.dateFormat
                : "DD/MM/YYYY",

        initialBalance:
            typeof settings.initialBalance === "number" &&
            Number.isFinite(settings.initialBalance) &&
            settings.initialBalance >= 0
                ? settings.initialBalance
                : 10000,

        notificationsEnabled:
            typeof settings.notificationsEnabled === "boolean"
                ? settings.notificationsEnabled
                : true,

        compactMode: typeof settings.compactMode === "boolean" ? settings.compactMode : false,
    };
}

export function saveSettings(settings: SettingsState): boolean {
    return storage.set(STORAGE_KEYS.SETTINGS, settings);
}

export function removeSettings(): boolean {
    return storage.remove(STORAGE_KEYS.SETTINGS);
}
