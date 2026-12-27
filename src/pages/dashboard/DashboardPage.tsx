import { lazy, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useAppDispatch, useAppSelector } from "../../app/store/hooks";
import {
    selectAnalyticsScopes,
    selectTradeAnalytics,
} from "../../entities/analytics/model/selectors";
import type { AnalyticsScope } from "../../entities/analytics/model/types";
import {
    selectTradesError,
    selectTradesLoaded,
    selectTradesLoading,
} from "../../entities/trade/model/selectors";
import { fetchTrades } from "../../entities/trade/model/tradesThunks";
import { MetricCard } from "../../shared/ui/metric-card/MetricCard";
import { buildDashboardMetrics } from "./lib/buildDashboardMetrics";
import { PageContent } from "../../app/router/PageContent";

import "./DashboardPage.css";

// KPI cards can render while the Recharts code and chart styles are loading.
const DashboardCharts = lazy(() =>
    import("./components/DashboardCharts").then((module) => ({ default: module.DashboardCharts })),
);

function scopeKey(scope: AnalyticsScope): string {
    return JSON.stringify([scope.accountId, scope.accountCurrency]);
}

function scopeLabel(scope: AnalyticsScope): string {
    const account = scope.accountId === "default-account" ? "Default account" : scope.accountId;
    return `${account} · ${scope.accountCurrency}`;
}

export function DashboardPage() {
    const dispatch = useAppDispatch();
    const scopes = useAppSelector(selectAnalyticsScopes);
    const currency = useAppSelector((state) => state.settings.currency);
    const isLoaded = useAppSelector(selectTradesLoaded);
    const isLoading = useAppSelector(selectTradesLoading);
    const error = useAppSelector(selectTradesError);
    const [selectedScope, setSelectedScope] = useState<AnalyticsScope | null>(null);

    const defaultScope = { accountId: "default-account", accountCurrency: currency };
    const preferredScope =
        scopes.find((scope) => scopeKey(scope) === scopeKey(defaultScope)) ??
        scopes[0] ??
        defaultScope;
    const { accountId, accountCurrency } = selectedScope ?? preferredScope;
    // Preserve the scope prop when only loading state or a different setting changes.
    const activeScope = useMemo(
        () => ({ accountId, accountCurrency }),
        [accountId, accountCurrency],
    );
    // Keep an explicitly selected scope available after its last trade is deleted.
    const options = scopes.some((scope) => scopeKey(scope) === scopeKey(activeScope))
        ? scopes
        : [...scopes, activeScope];

    const analytics = useAppSelector((state) =>
        selectTradeAnalytics(state, activeScope.accountId, activeScope.accountCurrency),
    );

    const metrics = useMemo(() => buildDashboardMetrics(analytics), [analytics]);

    function retry() {
        void dispatch(fetchTrades());
    }

    return (
        <section className="dashboard-page" aria-label="Trading performance">
            <header className="dashboard-page__intro">
                <div>
                    <h2>Performance overview</h2>
                    <p>Closed trades · All time</p>
                </div>
                <Link className="dashboard-page__button" to="/trades/new">
                    Add trade
                </Link>
            </header>

            {!isLoaded ? (
                error && !isLoading ? (
                    <div
                        className="dashboard-page__notice dashboard-page__notice--error"
                        role="alert"
                    >
                        <div>
                            <h3>Unable to load trading performance</h3>
                            <p>{error}</p>
                        </div>
                        <button className="dashboard-page__button" type="button" onClick={retry}>
                            Retry
                        </button>
                    </div>
                ) : (
                    <div className="dashboard-page__notice" role="status">
                        Loading trading performance...
                    </div>
                )
            ) : (
                <>
                    <div className="dashboard-page__toolbar">
                        <label className="dashboard-page__scope">
                            Account / currency
                            <select
                                value={scopeKey(activeScope)}
                                onChange={(event) => {
                                    const next = options.find(
                                        (scope) => scopeKey(scope) === event.target.value,
                                    );
                                    if (next) setSelectedScope(next);
                                }}
                            >
                                {options.map((scope) => (
                                    <option key={scopeKey(scope)} value={scopeKey(scope)}>
                                        {scopeLabel(scope)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        {isLoading && <p role="status">Updating trading performance...</p>}
                    </div>

                    {error && !isLoading && (
                        <div
                            className="dashboard-page__notice dashboard-page__notice--error"
                            role="alert"
                        >
                            <div>
                                <h3>Last available results</h3>
                                <p>{error}</p>
                            </div>
                            <button
                                className="dashboard-page__button"
                                type="button"
                                onClick={retry}
                            >
                                Refresh trades
                            </button>
                        </div>
                    )}

                    {analytics.totalTrades === 0 && (
                        <div className="dashboard-page__notice">
                            <div>
                                <h3>No closed trades for this account</h3>
                                <p>Record a completed trade to see your performance metrics.</p>
                            </div>
                        </div>
                    )}

                    <div
                        className="dashboard-page__metrics"
                        role="region"
                        aria-label="Performance metrics"
                        aria-busy={isLoading}
                    >
                        {metrics.map((metric) => (
                            <MetricCard key={metric.title} {...metric} />
                        ))}
                    </div>

                    <PageContent
                        loadingMessage="Loading performance charts..."
                        errorTitle="Unable to load performance charts"
                    >
                        <DashboardCharts scope={activeScope} />
                    </PageContent>
                </>
            )}
        </section>
    );
}
