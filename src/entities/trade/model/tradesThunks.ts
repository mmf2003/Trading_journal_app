import { createAsyncThunk } from "@reduxjs/toolkit";

import { getApiErrorMessage } from "../../../shared/api";

import { tradesApi } from "../api/tradesApi";

import type { CreateTradeInput, Trade, UpdateTradeInput } from "./types";

export type TradesStatus = "idle" | "loading" | "succeeded" | "failed";

type ThunkState = {
    trades: {
        status: TradesStatus;
    };
};

const createTradesThunk = createAsyncThunk.withTypes<{
    state: ThunkState;
    rejectValue: string;
}>();

const requestOptions = {
    condition: (_arg: unknown, { getState }: { getState: () => ThunkState }) =>
        getState().trades.status !== "loading",
};

export const fetchTrades = createTradesThunk<Trade[], void>(
    "trades/fetchAll",
    async (_, { rejectWithValue }) => {
        try {
            return await tradesApi.getAll();
        } catch (error) {
            return rejectWithValue(getApiErrorMessage(error));
        }
    },
    requestOptions,
);

export const addTrade = createTradesThunk<Trade, CreateTradeInput>(
    "trades/create",
    async (input, { rejectWithValue }) => {
        try {
            return await tradesApi.create(input);
        } catch (error) {
            return rejectWithValue(getApiErrorMessage(error));
        }
    },
    requestOptions,
);

export const editTrade = createTradesThunk<Trade, UpdateTradeInput>(
    "trades/update",
    async (input, { rejectWithValue }) => {
        try {
            return await tradesApi.update(input);
        } catch (error) {
            return rejectWithValue(getApiErrorMessage(error));
        }
    },
    requestOptions,
);

export const removeTrade = createTradesThunk<string, string>(
    "trades/remove",
    async (id, { rejectWithValue }) => {
        try {
            return await tradesApi.remove(id);
        } catch (error) {
            return rejectWithValue(getApiErrorMessage(error));
        }
    },
    requestOptions,
);
