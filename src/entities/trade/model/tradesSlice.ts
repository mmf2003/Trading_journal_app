import { createEntityAdapter, createSlice, isAnyOf } from "@reduxjs/toolkit";

import { journalRestored } from "../../../features/data-management/model/journalRestored";

import { addTrade, editTrade, fetchTrades, removeTrade } from "./tradesThunks";

import type { TradesStatus } from "./tradesThunks";
import type { Trade } from "./types";

export const tradesAdapter = createEntityAdapter<Trade>({
    sortComparer: (left, right) => Date.parse(right.closedAt) - Date.parse(left.closedAt),
});

const initialState = tradesAdapter.getInitialState({
    status: "idle" as TradesStatus,

    error: null as string | null,

    isLoaded: false,
});

const tradesSlice = createSlice({
    name: "trades",

    initialState,

    reducers: {},

    extraReducers: (builder) => {
        builder
            .addCase(journalRestored, (state, action) => {
                tradesAdapter.setAll(state, action.payload.trades);
                state.isLoaded = true;
                state.status = "succeeded";
                state.error = null;
            })
            .addCase(fetchTrades.fulfilled, (state, action) => {
                tradesAdapter.setAll(state, action.payload);

                state.isLoaded = true;
            })

            .addCase(addTrade.fulfilled, (state, action) => {
                tradesAdapter.upsertOne(state, action.payload);
            })

            .addCase(editTrade.fulfilled, (state, action) => {
                tradesAdapter.upsertOne(state, action.payload);
            })

            .addCase(removeTrade.fulfilled, (state, action) => {
                tradesAdapter.removeOne(state, action.payload);
            })

            .addMatcher(
                isAnyOf(
                    fetchTrades.pending,
                    addTrade.pending,
                    editTrade.pending,
                    removeTrade.pending,
                ),
                (state) => {
                    state.status = "loading";

                    state.error = null;
                },
            )

            .addMatcher(
                isAnyOf(
                    fetchTrades.fulfilled,
                    addTrade.fulfilled,
                    editTrade.fulfilled,
                    removeTrade.fulfilled,
                ),
                (state) => {
                    state.status = "succeeded";

                    state.error = null;
                },
            )

            .addMatcher(
                isAnyOf(
                    fetchTrades.rejected,
                    addTrade.rejected,
                    editTrade.rejected,
                    removeTrade.rejected,
                ),
                (state, action) => {
                    state.status = "failed";

                    state.error = action.payload ?? action.error.message ?? "Request failed.";
                },
            );
    },
});

export const tradesReducer = tradesSlice.reducer;
