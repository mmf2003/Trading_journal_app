import { createAsyncThunk } from "@reduxjs/toolkit";

import { getApiErrorMessage } from "../../../shared/api";
import { strategiesApi } from "../api/strategiesApi";
import type { Strategy, StrategyInput, UpdateStrategyInput } from "./strategySchema";

export type StrategiesStatus = "idle" | "loading" | "succeeded" | "failed";
type ThunkState = { strategies?: { status: StrategiesStatus; isLoaded: boolean } };

const createThunk = createAsyncThunk.withTypes<{ state: ThunkState; rejectValue: string }>();
const canFetch = {
    condition: (_arg: void, { getState }: { getState: () => ThunkState }) => {
        const state = getState().strategies;
        return Boolean(state && state.status !== "loading");
    },
};
const canMutate = {
    condition: (_arg: unknown, { getState }: { getState: () => ThunkState }) => {
        const state = getState().strategies;
        return Boolean(state?.isLoaded && state.status !== "loading");
    },
};

export const fetchStrategies = createThunk<Strategy[], void>(
    "strategies/fetchAll",
    async (_, { rejectWithValue }) => {
        try {
            return await strategiesApi.getAll();
        } catch (error) {
            return rejectWithValue(getApiErrorMessage(error));
        }
    },
    canFetch,
);

export const addStrategy = createThunk<Strategy, StrategyInput>(
    "strategies/create",
    async (input, { rejectWithValue }) => {
        try {
            return await strategiesApi.create(input);
        } catch (error) {
            return rejectWithValue(getApiErrorMessage(error));
        }
    },
    canMutate,
);

export const editStrategy = createThunk<Strategy, UpdateStrategyInput>(
    "strategies/update",
    async (input, { rejectWithValue }) => {
        try {
            return await strategiesApi.update(input);
        } catch (error) {
            return rejectWithValue(getApiErrorMessage(error));
        }
    },
    canMutate,
);

export const removeStrategy = createThunk<string, string>(
    "strategies/remove",
    async (id, { rejectWithValue }) => {
        try {
            return await strategiesApi.remove(id);
        } catch (error) {
            return rejectWithValue(getApiErrorMessage(error));
        }
    },
    canMutate,
);
