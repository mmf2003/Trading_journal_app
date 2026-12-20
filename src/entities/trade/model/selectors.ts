import type { RootState } from "../../../app/store/store";

import { tradesAdapter } from "./tradesSlice";

export const {
    selectAll: selectAllTrades,

    selectById: selectTradeById,

    selectTotal: selectTradesCount,
} = tradesAdapter.getSelectors<RootState>((state) => state.trades);

export const selectTradesStatus = (state: RootState) => state.trades.status;

export const selectTradesError = (state: RootState) => state.trades.error;

export const selectTradesLoaded = (state: RootState) => state.trades.isLoaded;

export const selectTradesLoading = (state: RootState) => state.trades.status === "loading";
