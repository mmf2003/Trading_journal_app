import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useAppDispatch, useAppSelector } from "../../app/store/hooks";
import {
    analyticsDimensions,
    calculateAdvancedAnalytics,
    sortAnalyticsGroups,
    type AnalyticsDimension,
    type AnalyticsGroup,
    type AnalyticsSort,
    type AnalyticsDateRange,
} from "../../entities/analytics/lib/calculateAdvancedAnalytics";
import { selectAnalyticsScopes } from "../../entities/analytics/model/selectors";
import type { AnalyticsScope, TradeAnalytics } from "../../entities/analytics/model/types";
import {
    selectAllTrades,
    selectTradesError,
    selectTradesLoaded,
    selectTradesLoading,
} from "../../entities/trade/model/selectors";
import { fetchTrades } from "../../entities/trade/model/tradesThunks";
import { MetricCard } from "../../shared/ui/metric-card/MetricCard";

import "./AnalyticsPage.css";

const pageSize = 8;
const number = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const money = (value: number | null, currency: string) =>
    value === null ? "—" : `${value > 0 ? "+" : ""}${number.format(value)} ${currency}`;
const percent = (value: number | null) => (value === null ? "—" : `${number.format(value)}%`);
const rMultiple = (value: number | null) => (value === null ? "—" : `${number.format(value)} R`);
const profitFactor = (metrics: TradeAnalytics) =>
    metrics.profitFactorStatus === "unbounded"
        ? "∞"
        : metrics.profitFactor === null
          ? "—"
          : number.format(metrics.profitFactor);
const trend = (value: number) => (value > 0 ? "positive" : value < 0 ? "negative" : "neutral");
const scopeKey = (scope: AnalyticsScope) =>
    JSON.stringify([scope.accountId, scope.accountCurrency]);
const scopeLabel = (scope: AnalyticsScope) =>
    `${scope.accountId === "default-account" ? "Default account" : scope.accountId} · ${scope.accountCurrency}`;

function GroupChart({
    rows,
    currency,
    maximum,
}: {
    rows: AnalyticsGroup[];
    currency: string;
    maximum: number;
}) {
    return (
        <section className="advanced-analytics__chart" aria-label="Net P&L by group">
            <h3>Net P&L by group</h3>
            <div className="advanced-analytics__axis" aria-hidden="true">
                <div>
                    <span>Loss</span>
                    <span>0</span>
                    <span>Profit</span>
                </div>
            </div>
            <ul>
                {rows.map(({ key, label, metrics }) => {
                    const width = (Math.abs(metrics.netPnl) / maximum) * 50;
                    return (
                        <li key={key}>
                            <div className="advanced-analytics__bar-label">
                                <strong>{label}</strong>
                                <span>{metrics.totalTrades} trades</span>
                            </div>
                            <div className="advanced-analytics__track" aria-hidden="true">
                                <span
                                    className={`advanced-analytics__bar is-${trend(metrics.netPnl)}`}
                                    style={{
                                        width: `${width}%`,
                                        left: `${metrics.netPnl < 0 ? 50 - width : 50}%`,
                                    }}
                                />
                            </div>
                            <strong className={`is-${trend(metrics.netPnl)}`}>
                                {money(metrics.netPnl, currency)}
                            </strong>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

function GroupTable({ rows, currency }: { rows: AnalyticsGroup[]; currency: string }) {
    return (
        <div
            className="advanced-analytics__table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Scrollable performance table"
        >
            <table aria-label="Group performance">
                <thead>
                    <tr>
                        <th scope="col">Group</th>
                        <th scope="col">Trades</th>
                        <th scope="col">W / L / BE</th>
                        <th scope="col">Win rate</th>
                        <th scope="col">Net P&L</th>
                        <th scope="col">Profit factor</th>
                        <th scope="col">Expectancy</th>
                        <th scope="col">Average R</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(({ key, label, metrics }) => (
                        <tr key={key}>
                            <th scope="row">{label}</th>
                            <td>{metrics.totalTrades}</td>
                            <td>
                                {metrics.winningTrades} / {metrics.losingTrades} /{" "}
                                {metrics.breakevenTrades}
                            </td>
                            <td>{percent(metrics.winRate)}</td>
                            <td className={`is-${trend(metrics.netPnl)}`}>
                                {money(metrics.netPnl, currency)}
                            </td>
                            <td>{profitFactor(metrics)}</td>
                            <td>{money(metrics.expectancy, currency)}</td>
                            <td
                                title={`${metrics.rMultipleCount} of ${metrics.totalTrades} trades with R recorded`}
                            >
                                {rMultiple(metrics.averageRMultiple)}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export function AnalyticsPage() {
    const dispatch = useAppDispatch();
    const trades = useAppSelector(selectAllTrades);
    const scopes = useAppSelector(selectAnalyticsScopes);
    const settingsCurrency = useAppSelector((state) => state.settings.currency);
    const isLoaded = useAppSelector(selectTradesLoaded);
    const isLoading = useAppSelector(selectTradesLoading);
    const error = useAppSelector(selectTradesError);

    const [selectedScope, setSelectedScope] = useState<AnalyticsScope | null>(null);
    const [dimension, setDimension] = useState<AnalyticsDimension>("strategy");
    const [range, setRange] = useState<AnalyticsDateRange>({ from: "", to: "" });
    const [sort, setSort] = useState<AnalyticsSort>("pnl-desc");
    const [page, setPage] = useState(0);

    const defaultScope = { accountId: "default-account", accountCurrency: settingsCurrency };
    const scope =
        selectedScope ??
        scopes.find((item) => scopeKey(item) === scopeKey(defaultScope)) ??
        scopes[0] ??
        defaultScope;
    const options = scopes.some((item) => scopeKey(item) === scopeKey(scope))
        ? scopes
        : [...scopes, scope];
    const { accountId, accountCurrency: currency } = scope;

    const report = useMemo(
        () =>
            calculateAdvancedAnalytics(
                trades,
                { accountId, accountCurrency: currency },
                dimension,
                range,
            ),
        [trades, accountId, currency, dimension, range],
    );
    const groups = useMemo(() => sortAnalyticsGroups(report.groups, sort), [report.groups, sort]);
    const currentPage = Math.min(page, Math.max(0, Math.ceil(groups.length / pageSize) - 1));
    const visible = groups.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
    const { overall, discipline } = report;
    const retry = () => void dispatch(fetchTrades());

    function changeDate(field: keyof AnalyticsDateRange, value: string) {
        setRange((current) => ({ ...current, [field]: value }));
        setPage(0);
    }

    return (
        <section className="advanced-analytics" aria-label="Advanced analytics">
            <header className="advanced-analytics__header">
                <div>
                    <h2>Advanced analytics</h2>
                    <p>Compare closed trades across strategies, setups and trading behavior.</p>
                </div>
                <Link className="advanced-analytics__primary" to="/trades/new">
                    Add trade
                </Link>
            </header>

            {!isLoaded ? (
                error && !isLoading ? (
                    <div className="advanced-analytics__panel" role="alert">
                        <p>{error}</p>
                        <button type="button" onClick={retry}>
                            Retry
                        </button>
                    </div>
                ) : (
                    <div className="advanced-analytics__panel" role="status">
                        Loading analytics...
                    </div>
                )
            ) : (
                <>
                    <div className="advanced-analytics__panel advanced-analytics__filters">
                        <label>
                            Account / currency
                            <select
                                value={scopeKey(scope)}
                                onChange={(event) => {
                                    const next = options.find(
                                        (item) => scopeKey(item) === event.target.value,
                                    );
                                    if (next) {
                                        setSelectedScope(next);
                                        setPage(0);
                                    }
                                }}
                            >
                                {options.map((item) => (
                                    <option key={scopeKey(item)} value={scopeKey(item)}>
                                        {scopeLabel(item)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Closed from
                            <input
                                type="date"
                                value={range.from}
                                onChange={(event) => changeDate("from", event.target.value)}
                            />
                        </label>
                        <label>
                            Closed to
                            <input
                                type="date"
                                value={range.to}
                                onChange={(event) => changeDate("to", event.target.value)}
                            />
                        </label>
                        <button
                            type="button"
                            onClick={() => {
                                setRange({ from: "", to: "" });
                                setPage(0);
                            }}
                        >
                            All time
                        </button>
                    </div>

                    {isLoading && <p role="status">Updating analytics...</p>}
                    {error && !isLoading && (
                        <div className="advanced-analytics__panel" role="alert">
                            <h3>Last available results</h3>
                            <p>{error}</p>
                            <button type="button" onClick={retry}>
                                Refresh trades
                            </button>
                        </div>
                    )}

                    {report.invalidRange ? (
                        <div className="advanced-analytics__panel" role="alert">
                            Start date must not be after end date.
                        </div>
                    ) : (
                        <>
                            <div
                                className="advanced-analytics__metrics"
                                aria-label="Analytics summary"
                            >
                                <MetricCard
                                    title="Net P&L"
                                    value={money(overall.netPnl, currency)}
                                    description="After commission and swap"
                                    trend={trend(overall.netPnl)}
                                />
                                <MetricCard
                                    title="Total trades"
                                    value={String(overall.totalTrades)}
                                    description={`${overall.winningTrades} wins · ${overall.losingTrades} losses · ${overall.breakevenTrades} breakeven`}
                                />
                                <MetricCard
                                    title="Plan compliance"
                                    value={percent(discipline.rate)}
                                    description={`${discipline.followed} followed · ${discipline.broken} broke · ${discipline.missing} not recorded`}
                                />
                            </div>

                            <section
                                className="advanced-analytics__panel"
                                aria-label="Performance breakdown"
                            >
                                <div className="advanced-analytics__breakdown-header">
                                    <h3>Performance breakdown</h3>
                                    <label>
                                        Sort by
                                        <select
                                            value={sort}
                                            onChange={(event) => {
                                                setSort(event.target.value as AnalyticsSort);
                                                setPage(0);
                                            }}
                                        >
                                            <option value="pnl-desc">Net P&L: highest first</option>
                                            <option value="pnl-asc">Net P&L: lowest first</option>
                                            <option value="count">Trade count</option>
                                            <option value="win-rate">Win rate</option>
                                        </select>
                                    </label>
                                </div>
                                <div
                                    className="advanced-analytics__dimensions"
                                    role="group"
                                    aria-label="Group by"
                                >
                                    {analyticsDimensions.map(({ key, label }) => (
                                        <button
                                            key={key}
                                            type="button"
                                            aria-pressed={dimension === key}
                                            onClick={() => {
                                                setDimension(key);
                                                setPage(0);
                                            }}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                {groups.length === 0 ? (
                                    <p className="advanced-analytics__empty">
                                        No closed trades match the selected account and dates.
                                    </p>
                                ) : (
                                    <>
                                        <GroupChart
                                            rows={visible}
                                            currency={currency}
                                            maximum={
                                                groups.reduce(
                                                    (maximum, group) =>
                                                        Math.max(
                                                            maximum,
                                                            Math.abs(group.metrics.netPnl),
                                                        ),
                                                    0,
                                                ) || 1
                                            }
                                        />
                                        <GroupTable rows={visible} currency={currency} />
                                        <div className="advanced-analytics__pagination">
                                            <span>
                                                Groups {currentPage * pageSize + 1}–
                                                {Math.min(
                                                    (currentPage + 1) * pageSize,
                                                    groups.length,
                                                )}{" "}
                                                of {groups.length}
                                            </span>
                                            <div>
                                                <button
                                                    type="button"
                                                    disabled={currentPage === 0}
                                                    onClick={() => setPage(currentPage - 1)}
                                                >
                                                    Previous
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={
                                                        (currentPage + 1) * pageSize >=
                                                        groups.length
                                                    }
                                                    onClick={() => setPage(currentPage + 1)}
                                                >
                                                    Next
                                                </button>
                                            </div>
                                        </div>
                                        <p className="advanced-analytics__note">
                                            Win rate includes breakeven trades in the denominator. ∞
                                            indicates gains without losses; — means unavailable.
                                            Average R uses only recorded R values. Plan compliance
                                            excludes unrecorded plan decisions. Small samples are
                                            not evidence of a persistent edge.
                                        </p>
                                    </>
                                )}
                            </section>
                        </>
                    )}
                </>
            )}
        </section>
    );
}
