import { createSelector } from "@reduxjs/toolkit";

import { calculateDrawdown } from "../lib/calculateDrawdown";
import { calculateScopedEquityCurve } from "../lib/calculateEquityCurve";
import { calculateScopedPerformanceCharts } from "../lib/calculatePerformanceCharts";
import { selectScopedTrades } from "./selectors";

// Separate selectors share the ordered scope. Drawdown reuses the equity result,
// rather than filtering/sorting the trades and computing the equity curve again.
export const selectEquityCurve = createSelector([selectScopedTrades], calculateScopedEquityCurve);

export const selectDrawdown = createSelector([selectEquityCurve], calculateDrawdown);

export const selectPerformanceCharts = createSelector(
    [selectScopedTrades],
    calculateScopedPerformanceCharts,
);
