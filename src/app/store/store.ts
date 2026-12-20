import { configureStore } from "@reduxjs/toolkit";

import { settingsReducer } from "../../features/settings/model/settingsSlice";

import { loadSettings, saveSettings } from "../../features/settings/model/settingsStorage";

const savedSettings = loadSettings();

export const store = configureStore({
    reducer: {
        settings: settingsReducer,
    },

    preloadedState: savedSettings
        ? {
              settings: savedSettings,
          }
        : undefined,

    devTools: import.meta.env.DEV,
});

let previousSettings = store.getState().settings;

store.subscribe(() => {
    const currentSettings = store.getState().settings;

    if (currentSettings !== previousSettings) {
        saveSettings(currentSettings);

        previousSettings = currentSettings;
    }
});

export type RootState = ReturnType<typeof store.getState>;

export type AppDispatch = typeof store.dispatch;

export type AppStore = typeof store;
