import { createSlice, isAnyOf } from "@reduxjs/toolkit";
import { journalRestored } from "../../../features/data-management/model/journalRestored";

import {
    addStrategy,
    editStrategy,
    fetchStrategies,
    removeStrategy,
    type StrategiesStatus,
} from "./strategiesThunks";
import type { Strategy } from "./strategySchema";

export type StrategiesState = {
    items: Strategy[];
    status: StrategiesStatus;
    isLoaded: boolean;
    error: string | null;
};

const initialState: StrategiesState = {
    items: [],
    status: "idle",
    isLoaded: false,
    error: null,
};

const slice = createSlice({
    name: "strategies",
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(journalRestored, (state, action) => {
                state.items = action.payload.strategies;
                state.isLoaded = true;
                state.status = "succeeded";
                state.error = null;
            })
            .addCase(fetchStrategies.fulfilled, (state, action) => {
                state.items = action.payload;
                state.isLoaded = true;
            })
            .addCase(addStrategy.fulfilled, (state, action) => {
                state.items.push(action.payload);
            })
            .addCase(editStrategy.fulfilled, (state, action) => {
                state.items = state.items.map((item) =>
                    item.id === action.payload.id ? action.payload : item,
                );
            })
            .addCase(removeStrategy.fulfilled, (state, action) => {
                state.items = state.items.filter((item) => item.id !== action.payload);
            })
            .addMatcher(
                isAnyOf(
                    fetchStrategies.pending,
                    addStrategy.pending,
                    editStrategy.pending,
                    removeStrategy.pending,
                ),
                (state) => {
                    state.status = "loading";
                    state.error = null;
                },
            )
            .addMatcher(
                isAnyOf(
                    fetchStrategies.fulfilled,
                    addStrategy.fulfilled,
                    editStrategy.fulfilled,
                    removeStrategy.fulfilled,
                ),
                (state) => {
                    state.status = "succeeded";
                    state.error = null;
                },
            )
            .addMatcher(
                isAnyOf(
                    fetchStrategies.rejected,
                    addStrategy.rejected,
                    editStrategy.rejected,
                    removeStrategy.rejected,
                ),
                (state, action) => {
                    state.status = "failed";
                    state.error = action.payload ?? action.error.message ?? "Request failed.";
                },
            );
    },
});

export const strategiesReducer = slice.reducer;

// Optional slice keeps existing isolated trade-form providers usable.
export const selectStrategiesState = (state: { strategies?: StrategiesState }): StrategiesState =>
    state.strategies ?? initialState;
export const selectAllStrategies = (state: { strategies?: StrategiesState }): Strategy[] =>
    selectStrategiesState(state).items;
