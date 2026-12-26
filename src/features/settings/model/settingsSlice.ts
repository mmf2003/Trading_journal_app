import { createSlice } from "@reduxjs/toolkit";
import type { PayloadAction } from "@reduxjs/toolkit";

import { journalRestored } from "../../data-management/model/journalRestored";

import type { Currency, DateFormat, SettingsState } from "./types";

const initialState: SettingsState = {
    currency: "USD",
    dateFormat: "DD/MM/YYYY",
    initialBalance: 10000,
    notificationsEnabled: true,
    compactMode: false,
};

const settingsSlice = createSlice({
    name: "settings",
    initialState,

    reducers: {
        setCurrency(state, action: PayloadAction<Currency>) {
            state.currency = action.payload;
        },

        setDateFormat(state, action: PayloadAction<DateFormat>) {
            state.dateFormat = action.payload;
        },

        setInitialBalance(state, action: PayloadAction<number>) {
            if (Number.isFinite(action.payload) && action.payload >= 0) {
                state.initialBalance = action.payload;
            }
        },

        setNotificationsEnabled(state, action: PayloadAction<boolean>) {
            state.notificationsEnabled = action.payload;
        },

        setCompactMode(state, action: PayloadAction<boolean>) {
            state.compactMode = action.payload;
        },

        resetSettings() {
            return { ...initialState };
        },
    },
    extraReducers: (builder) => {
        builder.addCase(journalRestored, (state, action) => {
            if (action.payload.settings) return action.payload.settings;
            return state;
        });
    },
});

export const {
    setCurrency,
    setDateFormat,
    setInitialBalance,
    setNotificationsEnabled,
    setCompactMode,
    resetSettings,
} = settingsSlice.actions;

export const settingsReducer = settingsSlice.reducer;
