// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS } from "../../../shared/storage";
import { loadSettings, removeSettings, saveSettings } from "./settingsStorage";
import {
    settingsReducer,
    setCurrency,
    setDateFormat,
    setInitialBalance,
    setNotificationsEnabled,
    setCompactMode,
    resetSettings,
} from "./settingsSlice";

const defaults = settingsReducer(undefined, { type: "init" });

describe("Settings persistence and validation", () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
    });

    it("returns undefined when settings do not exist", () => {
        expect(loadSettings()).toBeUndefined();
    });

    it.each(["null", "42", '"text"', "true", "{invalid"])(
        "safely handles invalid stored settings: %s",
        (raw) => {
            vi.spyOn(console, "error").mockImplementation(() => {});
            localStorage.setItem(STORAGE_KEYS.SETTINGS, raw);
            expect(loadSettings()).toBeUndefined();
        },
    );

    it("recovers defaults for invalid individual fields", () => {
        localStorage.setItem(
            STORAGE_KEYS.SETTINGS,
            JSON.stringify({
                currency: "INVALID",
                dateFormat: "INVALID",
                initialBalance: -1,
                notificationsEnabled: "yes",
                compactMode: 1,
            }),
        );
        expect(loadSettings()).toEqual(defaults);
    });

    it("preserves valid partial settings and fills missing defaults", () => {
        localStorage.setItem(
            STORAGE_KEYS.SETTINGS,
            JSON.stringify({
                currency: "GBP",
                initialBalance: 0,
                compactMode: true,
            }),
        );
        expect(loadSettings()).toEqual({
            ...defaults,
            currency: "GBP",
            initialBalance: 0,
            compactMode: true,
        });
    });

    it("round-trips all user preferences and removes settings", () => {
        const settings = {
            ...defaults,
            currency: "USDT" as const,
            dateFormat: "YYYY-MM-DD" as const,
            initialBalance: 24000,
            notificationsEnabled: false,
            compactMode: true,
        };
        expect(saveSettings(settings)).toBe(true);
        expect(loadSettings()).toEqual(settings);
        expect(removeSettings()).toBe(true);
        expect(loadSettings()).toBeUndefined();
    });

    it("reports storage write and removal failures without destroying existing settings", () => {
        saveSettings(defaults);
        vi.spyOn(console, "error").mockImplementation(() => {});
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("Quota");
        });
        vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
            throw new Error("Denied");
        });
        expect(saveSettings({ ...defaults, currency: "EUR" })).toBe(false);
        expect(removeSettings()).toBe(false);
        expect(loadSettings()).toEqual(defaults);
    });

    it("applies settings reducer actions and restores defaults", () => {
        const actions = [
            setCurrency("EUR"),
            setDateFormat("MM/DD/YYYY"),
            setInitialBalance(5000),
            setNotificationsEnabled(false),
            setCompactMode(true),
        ];
        const changed = actions.reduce((state, action) => settingsReducer(state, action), defaults);
        expect(changed).toEqual({
            currency: "EUR",
            dateFormat: "MM/DD/YYYY",
            initialBalance: 5000,
            notificationsEnabled: false,
            compactMode: true,
        });
        expect(settingsReducer(changed, resetSettings())).toEqual(defaults);
    });

    it.each([-1, NaN, Infinity])("rejects invalid balance %s", (balance) => {
        expect(settingsReducer(defaults, setInitialBalance(balance))).toBe(defaults);
    });
});
