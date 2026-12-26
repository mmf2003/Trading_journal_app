import type { RootState } from "../../../app/store/store";

import { tradesAdapter } from "./tradesSlice";

export type TradeRootState = Pick<RootState, "trades">;

export const {
    selectAll: selectAllTrades,

    selectById: selectTradeById,

    selectTotal: selectTradesCount,
} = tradesAdapter.getSelectors<TradeRootState>((state) => state.trades);

export const selectTradesStatus = (state: TradeRootState) => state.trades.status;

export const selectTradesError = (state: TradeRootState) => state.trades.error;

export const selectTradesLoaded = (state: TradeRootState) => state.trades.isLoaded;

export const selectTradesLoading = (state: TradeRootState) => state.trades.status === "loading";
