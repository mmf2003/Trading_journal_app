import { createSelector } from "@reduxjs/toolkit";

import { selectAllTrades, type TradeRootState } from "../../trade/model/selectors";
import {
    calculateScopedTradeAnalytics,
    getAnalyticsScopes,
    getScopedTrades,
} from "../lib/calculateTradeAnalytics";

export const selectAccountId = (_state: TradeRootState, accountId: string) => accountId;
export const selectAccountCurrency = (
    _state: TradeRootState,
    _accountId: string,
    accountCurrency: string,
) => accountCurrency;

export const selectAnalyticsScopes = createSelector([selectAllTrades], getAnalyticsScopes);

// All dashboard selectors reuse this sorted, account-isolated list.
export const selectScopedTrades = createSelector(
    [selectAllTrades, selectAccountId, selectAccountCurrency],
    (trades, accountId, accountCurrency) => getScopedTrades(trades, { accountId, accountCurrency }),
);

export const selectTradeAnalytics = createSelector(
    [selectScopedTrades, selectAccountId, selectAccountCurrency],
    (trades, accountId, accountCurrency) =>
        calculateScopedTradeAnalytics(trades, { accountId, accountCurrency }),
);
