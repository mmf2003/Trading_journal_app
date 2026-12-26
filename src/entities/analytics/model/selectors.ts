import { createSelector } from "@reduxjs/toolkit";

import { selectAllTrades, type TradeRootState } from "../../trade/model/selectors";

import { calculateTradeAnalytics, getAnalyticsScopes } from "../lib/calculateTradeAnalytics";

const selectAccountId = (_state: TradeRootState, accountId: string) => accountId;

const selectAccountCurrency = (
    _state: TradeRootState,
    _accountId: string,
    accountCurrency: string,
) => accountCurrency;

export const selectAnalyticsScopes = createSelector([selectAllTrades], getAnalyticsScopes);

export const selectTradeAnalytics = createSelector(
    [selectAllTrades, selectAccountId, selectAccountCurrency],
    (trades, accountId, accountCurrency) =>
        calculateTradeAnalytics(trades, {
            accountId,
            accountCurrency,
        }),
);
