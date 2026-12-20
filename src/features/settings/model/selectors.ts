import type { RootState } from "../../../app/store/store";

export const selectSettings = (state: RootState) => state.settings;

export const selectCurrency = (state: RootState) => state.settings.currency;

export const selectDateFormat = (state: RootState) => state.settings.dateFormat;

export const selectInitialBalance = (state: RootState) => state.settings.initialBalance;

export const selectNotificationsEnabled = (state: RootState) => state.settings.notificationsEnabled;

export const selectCompactMode = (state: RootState) => state.settings.compactMode;
