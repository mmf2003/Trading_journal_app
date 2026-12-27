import { useMemo, useState } from "react";
import { addMonths, format, isSameMonth, startOfMonth } from "date-fns";
import { Link } from "react-router-dom";

import { useAppDispatch, useAppSelector } from "../../app/store/hooks";
import {
    calculateTradingCalendar,
    calendarDayTone,
    calendarWeekdays,
    type CalendarDay,
    type CalendarWeek,
    type CalendarWeekday,
} from "../../entities/analytics/lib/calculateTradingCalendar";
import { selectAnalyticsScopes } from "../../entities/analytics/model/selectors";
import type { AnalyticsScope } from "../../entities/analytics/model/types";
import {
    selectAllTrades,
    selectTradesError,
    selectTradesLoaded,
    selectTradesLoading,
} from "../../entities/trade/model/selectors";
import { fetchTrades } from "../../entities/trade/model/tradesThunks";
import { MetricCard } from "../../shared/ui/metric-card/MetricCard";

import "./CalendarPage.css";

const number = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});
const compact = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
});
const money = (value: number, currency: string) => `${signed(value)} ${currency}`;
const signed = (value: number) => `${value > 0 ? "+" : ""}${number.format(value)}`;
const compactSigned = (value: number) =>
    Math.abs(value) >= 1000 ? `${value > 0 ? "+" : ""}${compact.format(value)}` : signed(value);
const percent = (value: number | null) => (value === null ? "—" : `${number.format(value)}%`);
const trend = (value: number) => (value > 0 ? "positive" : value < 0 ? "negative" : "neutral");
const scopeKey = (scope: AnalyticsScope) =>
    JSON.stringify([scope.accountId, scope.accountCurrency]);
const scopeLabel = (scope: AnalyticsScope) =>
    `${scope.accountId === "default-account" ? "Default account" : scope.accountId} · ${scope.accountCurrency}`;

function MonthGrid({
    weeks,
    maximum,
    currency,
    selected,
    today,
    onSelect,
}: {
    weeks: CalendarWeek[];
    maximum: number;
    currency: string;
    selected: string | null;
    today: string;
    onSelect: (date: string) => void;
}) {
    return (
        <div
            className="trading-calendar__grid-scroll"
            role="region"
            aria-label="Scrollable monthly calendar"
            tabIndex={0}
        >
            <div className="trading-calendar__grid" role="group" aria-label="Monthly calendar">
                {calendarWeekdays.map((name) => (
                    <span className="trading-calendar__weekday" key={name}>
                        {name}
                    </span>
                ))}
                {weeks.flatMap((week) =>
                    week.days.map((day, index) =>
                        day ? (
                            <button
                                type="button"
                                key={day.key}
                                className={`trading-calendar__day tone-${calendarDayTone(day, maximum)}`}
                                aria-label={`${day.key}, ${day.trades.length ? money(day.metrics.netPnl, currency) : "no trades"}, ${day.trades.length} trades`}
                                aria-pressed={selected === day.key}
                                aria-current={today === day.key ? "date" : undefined}
                                onClick={() => onSelect(day.key)}
                                title={`${format(day.date, "MMMM d, yyyy")} · ${day.trades.length ? money(day.metrics.netPnl, currency) : "No trades"}`}
                            >
                                <span className="trading-calendar__day-number">
                                    {day.date.getDate()}
                                </span>
                                {day.trades.length > 0 && (
                                    <>
                                        <strong className="trading-calendar__day-pnl">
                                            {compactSigned(day.metrics.netPnl)}
                                        </strong>
                                        <span className="trading-calendar__day-count">
                                            {day.trades.length}{" "}
                                            {day.trades.length === 1 ? "trade" : "trades"}
                                        </span>
                                    </>
                                )}
                            </button>
                        ) : (
                            <div
                                key={`${week.key}-empty-${index}`}
                                className="trading-calendar__outside"
                                aria-hidden="true"
                            />
                        ),
                    ),
                )}
            </div>
        </div>
    );
}

function DayDetails({ day, currency }: { day: CalendarDay; currency: string }) {
    const [page, setPage] = useState(0);
    const size = 10;
    const currentPage = Math.min(page, Math.max(0, Math.ceil(day.trades.length / size) - 1));
    const visible = day.trades.slice(currentPage * size, (currentPage + 1) * size);

    return (
        <section className="trading-calendar__panel" aria-label="Selected day">
            <div className="trading-calendar__section-header">
                <div>
                    <h3>{format(day.date, "EEEE, MMMM d, yyyy")}</h3>
                    <p>
                        {day.metrics.totalTrades} trades · {day.metrics.winningTrades} wins ·{" "}
                        {day.metrics.losingTrades} losses · {day.metrics.breakevenTrades} breakeven
                    </p>
                </div>
                <strong className={`trading-calendar__day-total is-${trend(day.metrics.netPnl)}`}>
                    {money(day.metrics.netPnl, currency)}
                </strong>
            </div>
            {day.trades.length === 0 ? (
                <p className="trading-calendar__empty">No closed trades on this day.</p>
            ) : (
                <>
                    <div
                        className="trading-calendar__table-scroll"
                        role="region"
                        aria-label="Scrollable day trades"
                        tabIndex={0}
                    >
                        <table aria-label="Selected day trades">
                            <thead>
                                <tr>
                                    <th scope="col">Symbol</th>
                                    <th scope="col">Direction</th>
                                    <th scope="col">Closed (local)</th>
                                    <th scope="col">Strategy</th>
                                    <th scope="col">Net P&L</th>
                                    <th scope="col">Details</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visible.map((trade) => (
                                    <tr key={trade.id}>
                                        <th scope="row">{trade.symbol}</th>
                                        <td className="trading-calendar__capitalize">
                                            {trade.direction}
                                        </td>
                                        <td>{format(new Date(trade.closedAt), "HH:mm")}</td>
                                        <td>{trade.strategy?.trim() || "—"}</td>
                                        <td className={`is-${trend(trade.netPnl)}`}>
                                            {money(trade.netPnl, currency)}
                                        </td>
                                        <td>
                                            <Link to={`/trades/${encodeURIComponent(trade.id)}`}>
                                                View trade
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {day.trades.length > size && (
                        <div className="trading-calendar__section-header trading-calendar__pagination">
                            <span>
                                Trades {currentPage * size + 1}–
                                {Math.min((currentPage + 1) * size, day.trades.length)} of{" "}
                                {day.trades.length}
                            </span>
                            <div>
                                <button
                                    type="button"
                                    disabled={currentPage === 0}
                                    onClick={() => setPage(currentPage - 1)}
                                >
                                    Previous trades
                                </button>
                                <button
                                    type="button"
                                    disabled={(currentPage + 1) * size >= day.trades.length}
                                    onClick={() => setPage(currentPage + 1)}
                                >
                                    Next trades
                                </button>
                            </div>
                        </div>
                    )}
                </>
            )}
        </section>
    );
}

function PeriodTables({
    weeks,
    weekdays,
    currency,
}: {
    weeks: CalendarWeek[];
    weekdays: CalendarWeekday[];
    currency: string;
}) {
    return (
        <div className="trading-calendar__reports">
            <section className="trading-calendar__panel">
                <h3>Weekly performance</h3>
                <p>Only dates in the selected month are included.</p>
                <div
                    className="trading-calendar__table-scroll"
                    role="region"
                    aria-label="Scrollable weekly performance"
                    tabIndex={0}
                >
                    <table aria-label="Weekly performance">
                        <thead>
                            <tr>
                                <th scope="col">Week</th>
                                <th scope="col">Trades</th>
                                <th scope="col">Win rate</th>
                                <th scope="col">Net P&L</th>
                            </tr>
                        </thead>
                        <tbody>
                            {weeks.map(({ key, from, to, metrics }) => (
                                <tr key={key}>
                                    <th scope="row">
                                        {format(from, "MMM d")}–{format(to, "d")}
                                    </th>
                                    <td>{metrics.totalTrades}</td>
                                    <td>{percent(metrics.winRate)}</td>
                                    <td className={`is-${trend(metrics.netPnl)}`}>
                                        {money(metrics.netPnl, currency)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
            <section className="trading-calendar__panel">
                <h3>Performance by weekday</h3>
                <p>Closed trades grouped by the local closing weekday.</p>
                <div
                    className="trading-calendar__table-scroll"
                    role="region"
                    aria-label="Scrollable weekday performance"
                    tabIndex={0}
                >
                    <table aria-label="Weekday performance">
                        <thead>
                            <tr>
                                <th scope="col">Day</th>
                                <th scope="col">Active days</th>
                                <th scope="col">Trades</th>
                                <th scope="col">Win rate</th>
                                <th scope="col">Net P&L</th>
                            </tr>
                        </thead>
                        <tbody>
                            {weekdays.map(({ label, activeDays, metrics }) => (
                                <tr key={label}>
                                    <th scope="row">{label}</th>
                                    <td>{activeDays}</td>
                                    <td>{metrics.totalTrades}</td>
                                    <td>{percent(metrics.winRate)}</td>
                                    <td className={`is-${trend(metrics.netPnl)}`}>
                                        {money(metrics.netPnl, currency)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}

export function CalendarPage() {
    const dispatch = useAppDispatch();
    const trades = useAppSelector(selectAllTrades);
    const scopes = useAppSelector(selectAnalyticsScopes);
    const settingsCurrency = useAppSelector((state) => state.settings.currency);
    const isLoaded = useAppSelector(selectTradesLoaded);
    const isLoading = useAppSelector(selectTradesLoading);
    const error = useAppSelector(selectTradesError);
    const [selectedScope, setSelectedScope] = useState<AnalyticsScope | null>(null);
    const [month, setMonth] = useState(() => startOfMonth(new Date()));
    const [selectedDay, setSelectedDay] = useState<string | null>(null);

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

    const calendar = useMemo(
        () => calculateTradingCalendar(trades, { accountId, accountCurrency: currency }, month),
        [trades, accountId, currency, month],
    );
    const selected = calendar.days.find((day) => day.key === selectedDay);
    const today = new Date();
    const retry = () => void dispatch(fetchTrades());

    function changeMonth(next: Date) {
        setMonth(startOfMonth(next));
        setSelectedDay(null);
    }

    return (
        <section className="trading-calendar" aria-label="Trading calendar">
            <header className="trading-calendar__section-header">
                <div>
                    <h2>Trading calendar</h2>
                    <p>Daily net P&L and closed trades by local closing date.</p>
                </div>
                <Link className="trading-calendar__primary" to="/trades/new">
                    Add trade
                </Link>
            </header>

            {!isLoaded ? (
                error && !isLoading ? (
                    <div className="trading-calendar__panel" role="alert">
                        <p>{error}</p>
                        <button type="button" onClick={retry}>
                            Retry
                        </button>
                    </div>
                ) : (
                    <div className="trading-calendar__panel" role="status">
                        Loading calendar...
                    </div>
                )
            ) : (
                <>
                    <div className="trading-calendar__panel trading-calendar__toolbar">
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
                                        setSelectedDay(null);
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
                        <div className="trading-calendar__controls">
                            <button type="button" onClick={() => changeMonth(today)}>
                                This month
                            </button>
                            <button
                                type="button"
                                disabled={!calendar.latestTradeDate}
                                onClick={() => {
                                    if (calendar.latestTradeDate) {
                                        setMonth(startOfMonth(calendar.latestTradeDate));
                                        setSelectedDay(
                                            format(calendar.latestTradeDate, "yyyy-MM-dd"),
                                        );
                                    }
                                }}
                            >
                                Latest trade
                            </button>
                        </div>
                    </div>

                    {isLoading && <p role="status">Updating calendar...</p>}
                    {error && !isLoading && (
                        <div className="trading-calendar__panel" role="alert">
                            <h3>Last available results</h3>
                            <p>{error}</p>
                            <button type="button" onClick={retry}>
                                Refresh trades
                            </button>
                        </div>
                    )}

                    <div className="trading-calendar__metrics" aria-label="Monthly summary">
                        <MetricCard
                            title="Monthly net P&L"
                            value={money(calendar.overall.netPnl, currency)}
                            description={format(month, "MMMM yyyy")}
                            trend={trend(calendar.overall.netPnl)}
                        />
                        <MetricCard
                            title="Closed trades"
                            value={String(calendar.overall.totalTrades)}
                            description={`${calendar.overall.winningTrades} wins · ${calendar.overall.losingTrades} losses · ${calendar.overall.breakevenTrades} breakeven`}
                        />
                        <MetricCard
                            title="Win rate"
                            value={percent(calendar.overall.winRate)}
                            description="Wins / all closed trades"
                        />
                        <MetricCard
                            title="Trading days"
                            value={String(calendar.tradingDays)}
                            description={`${calendar.profitableDays} profitable · ${calendar.losingDays} losing · ${calendar.flatDays} flat`}
                        />
                    </div>

                    <section className="trading-calendar__panel" aria-label="Calendar heatmap">
                        <div className="trading-calendar__section-header">
                            <h3 aria-live="polite">{format(month, "MMMM yyyy")}</h3>
                            <div className="trading-calendar__controls">
                                <button
                                    type="button"
                                    onClick={() => changeMonth(addMonths(month, -1))}
                                    aria-label="Previous month"
                                >
                                    ‹
                                </button>
                                <button
                                    type="button"
                                    onClick={() => changeMonth(addMonths(month, 1))}
                                    aria-label="Next month"
                                >
                                    ›
                                </button>
                            </div>
                        </div>
                        <div className="trading-calendar__legend" aria-label="Calendar legend">
                            <span>
                                <i className="tone-loss-3" />
                                Loss
                            </span>
                            <span>
                                <i className="tone-flat" />
                                Flat
                            </span>
                            <span>
                                <i className="tone-profit-3" />
                                Profit
                            </span>
                            <span>
                                <i className="tone-empty" />
                                No trades
                            </span>
                            <span>
                                {currency} · stronger color = larger daily absolute P&L this month
                            </span>
                        </div>
                        {calendar.tradingDays === 0 && (
                            <p>No closed trades for {format(month, "MMMM yyyy")}.</p>
                        )}
                        <MonthGrid
                            weeks={calendar.weeks}
                            maximum={calendar.maxAbsDayPnl}
                            currency={currency}
                            selected={selectedDay}
                            today={isSameMonth(today, month) ? format(today, "yyyy-MM-dd") : ""}
                            onSelect={setSelectedDay}
                        />
                    </section>

                    {selected ? (
                        <DayDetails
                            key={`${scopeKey(scope)}:${selected.key}`}
                            day={selected}
                            currency={currency}
                        />
                    ) : (
                        <div className="trading-calendar__panel trading-calendar__empty">
                            Select a day to view its closed trades.
                        </div>
                    )}

                    <PeriodTables
                        weeks={calendar.weeks}
                        weekdays={calendar.weekdays}
                        currency={currency}
                    />
                </>
            )}
        </section>
    );
}
