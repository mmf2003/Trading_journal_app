import { createSelector } from "@reduxjs/toolkit";

import type { RootState } from "../../../app/store/store";
import { selectAllTrades } from "../../trade/model/selectors";
import { calculateTradeAnalytics, getAnalyticsScopes } from "../lib/calculateTradeAnalytics";

const selectAccountId = (_state: RootState, accountId: string) => accountId;
const selectAccountCurrency = (_state: RootState, _accountId: string, accountCurrency: string) =>
    accountCurrency;

export const selectAnalyticsScopes = createSelector([selectAllTrades], getAnalyticsScopes);

export const selectTradeAnalytics = createSelector(
    [selectAllTrades, selectAccountId, selectAccountCurrency],
    (trades, accountId, accountCurrency) =>
        calculateTradeAnalytics(trades, { accountId, accountCurrency }),
);
