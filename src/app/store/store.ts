import { configureStore } from "@reduxjs/toolkit";

import { settingsReducer } from "../../features/settings/model/settingsSlice";

export const store = configureStore({
    reducer: {
        settings: settingsReducer,
    },

    devTools: import.meta.env.DEV,
});

export type RootState = ReturnType<typeof store.getState>;

export type AppDispatch = typeof store.dispatch;

export type AppStore = typeof store;
