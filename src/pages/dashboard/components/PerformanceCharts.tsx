import { memo, useState } from "react";
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Pie,
    PieChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import { useAppSelector } from "../../../app/store/hooks";
import type {
    PerformanceBucket,
    DistributionBucket,
} from "../../../entities/analytics/lib/calculatePerformanceCharts";
import { selectPerformanceCharts } from "../../../entities/analytics/model/dashboardSelectors";
import type { AnalyticsScope } from "../../../entities/analytics/model/types";
import type { TradeResult } from "../../../entities/trade/model/types";

import "./PerformanceCharts.css";

const colors = {
    positive: "#34d399",
    negative: "#fb7185",
    neutral: "#94a3b8",
};

const resultColors: Record<TradeResult, string> = {
    win: colors.positive,
    loss: colors.negative,
    breakeven: colors.neutral,
};

const numberFormat = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const axisFormat = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
});

const axisTick = { fill: "#94a3b8", fontSize: 11 };

const tooltipStyle = {
    backgroundColor: "#0f172a",
    border: "1px solid #334155",
    borderRadius: 10,
};

function money(value: number, currency: string): string {
    const normalized = Number(value.toFixed(2));
    return `${normalized > 0 ? "+" : ""}${numberFormat.format(normalized === 0 ? 0 : normalized)} ${currency}`;
}

function percent(value: number | null): string {
    return value === null ? "—" : `${numberFormat.format(value)}%`;
}

function pnlClass(value: number): string {
    return value > 0
        ? "performance-charts__positive"
        : value < 0
          ? "performance-charts__negative"
          : "";
}

function pnlColor(value: number): string {
    return value > 0 ? colors.positive : value < 0 ? colors.negative : colors.neutral;
}

type PnlChartProps = {
    title: string;
    description: string;
    rows: PerformanceBucket[];
    currency: string;
    pageSize: number;
    chronological?: boolean;
    horizontal?: boolean;
    showTable?: boolean;
    shortDate?: boolean;
};

function PnlChart({
    title,
    description,
    rows,
    currency,
    pageSize,
    chronological = false,
    horizontal = false,
    showTable = false,
    shortDate = false,
}: PnlChartProps) {
    const [page, setPage] = useState(0);
    const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
    const currentPage = Math.min(page, lastPage);

    // Period charts start with the latest periods; ranked charts start at the top.
    const end = chronological
        ? rows.length - currentPage * pageSize
        : Math.min(rows.length, (currentPage + 1) * pageSize);
    const start = chronological ? Math.max(0, end - pageSize) : currentPage * pageSize;
    const visible = rows.slice(start, end);
    const total = visible.reduce((sum, row) => sum + row.netPnl, 0);

    const values = visible.map((row) => row.netPnl);
    const min = Math.min(0, ...values);
    const max = Math.max(0, ...values);
    // Keep zero visible, even when all results are profits, losses or zero.
    const domain: [number, number] = [min, min === 0 && max === 0 ? 1 : max];

    return (
        <section className="performance-charts__panel" aria-label={title}>
            <header className="performance-charts__heading">
                <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                </div>
                <strong className={pnlClass(total)} aria-label="Shown net P&L">
                    {money(total, currency)}
                </strong>
            </header>

            <div
                className="performance-charts__plot"
                style={horizontal ? { height: Math.max(180, visible.length * 34 + 54) } : undefined}
            >
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                        data={visible}
                        layout={horizontal ? "vertical" : "horizontal"}
                        margin={{ top: 12, right: 12, bottom: 8, left: 0 }}
                        accessibilityLayer
                    >
                        <CartesianGrid
                            stroke="#263449"
                            strokeDasharray="4 4"
                            vertical={horizontal}
                            horizontal={!horizontal}
                        />
                        {horizontal ? (
                            <>
                                <XAxis
                                    type="number"
                                    domain={domain}
                                    tickFormatter={(value) => axisFormat.format(value)}
                                    tick={axisTick}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <YAxis
                                    type="category"
                                    dataKey="label"
                                    width={100}
                                    tick={axisTick}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <ReferenceLine x={0} stroke="#64748b" />
                            </>
                        ) : (
                            <>
                                <XAxis
                                    dataKey="label"
                                    tickFormatter={(value) =>
                                        shortDate ? String(value).slice(5) : String(value)
                                    }
                                    tick={axisTick}
                                    axisLine={false}
                                    tickLine={false}
                                    minTickGap={18}
                                />
                                <YAxis
                                    type="number"
                                    domain={domain}
                                    width={60}
                                    tickFormatter={(value) => axisFormat.format(value)}
                                    tick={axisTick}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <ReferenceLine y={0} stroke="#64748b" />
                            </>
                        )}
                        <Tooltip
                            contentStyle={tooltipStyle}
                            labelStyle={{ color: "#cbd5e1" }}
                            itemStyle={{ color: "#f8fafc" }}
                            formatter={(value) => money(Number(value), currency)}
                        />
                        <Bar
                            dataKey="netPnl"
                            name="Net P&L"
                            maxBarSize={36}
                            isAnimationActive={false}
                        >
                            {visible.map((row) => (
                                <Cell key={row.key} fill={pnlColor(row.netPnl)} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>

            {showTable && (
                <div
                    className="performance-charts__table-scroll"
                    role="region"
                    aria-label={`Scrollable ${title} table`}
                    tabIndex={0}
                >
                    <table className="performance-charts__table">
                        <thead>
                            <tr>
                                <th scope="col">{horizontal ? "Symbol" : "Direction"}</th>
                                <th scope="col">Trades</th>
                                <th scope="col">Win rate</th>
                                <th scope="col">Net P&L</th>
                            </tr>
                        </thead>
                        <tbody>
                            {visible.map((row) => (
                                <tr key={row.key}>
                                    <th scope="row">{row.label}</th>
                                    <td>{row.count}</td>
                                    <td>{percent(row.winRate)}</td>
                                    <td className={pnlClass(row.netPnl)}>
                                        {row.count === 0 ? "—" : money(row.netPnl, currency)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {lastPage > 0 && (
                <div className="performance-charts__pagination">
                    <button
                        type="button"
                        disabled={currentPage >= lastPage}
                        onClick={() => setPage(currentPage + 1)}
                    >
                        {chronological ? "Older" : "Next"}
                    </button>
                    <span>
                        {start + 1}–{end} of {rows.length}
                    </span>
                    <button
                        type="button"
                        disabled={currentPage === 0}
                        onClick={() => setPage(currentPage - 1)}
                    >
                        {chronological ? "Newer" : "Previous"}
                    </button>
                </div>
            )}
        </section>
    );
}

function TradeDistribution({ rows, total }: { rows: DistributionBucket[]; total: number }) {
    const nonzero = rows.filter((row) => row.count > 0);
    return (
        <section className="performance-charts__panel" aria-label="Trade Distribution">
            <header className="performance-charts__heading">
                <div>
                    <h3>Trade Distribution</h3>
                    <p>By realized net result</p>
                </div>
                <strong>{total} trades</strong>
            </header>
            <div className="performance-charts__plot">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart accessibilityLayer>
                        <Pie
                            data={nonzero}
                            dataKey="count"
                            nameKey="label"
                            innerRadius="52%"
                            outerRadius="82%"
                            stroke="#0f172a"
                            strokeWidth={2}
                            isAnimationActive={false}
                        >
                            {nonzero.map((row) => (
                                <Cell key={row.key} fill={resultColors[row.key]} />
                            ))}
                        </Pie>
                        <Tooltip
                            contentStyle={tooltipStyle}
                            itemStyle={{ color: "#f8fafc" }}
                            formatter={(value) => `${value} trades`}
                        />
                    </PieChart>
                </ResponsiveContainer>
            </div>
            <ul className="performance-charts__legend" aria-label="Trade outcome totals">
                {rows.map((row) => (
                    <li key={row.key}>
                        <span
                            className="performance-charts__legend-dot"
                            style={{ backgroundColor: resultColors[row.key] }}
                        />
                        <span>{row.label}</span>
                        <strong>{row.count}</strong>
                        <span>{percent(row.percent)}</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

export const PerformanceCharts = memo(function PerformanceCharts({
    scope,
}: {
    scope: AnalyticsScope;
}) {
    const { accountId, accountCurrency } = scope;
    const data = useAppSelector((state) =>
        selectPerformanceCharts(state, accountId, accountCurrency),
    );

    return (
        <section className="performance-charts" aria-label="Performance charts">
            <header>
                <h2>Performance Charts</h2>
                <p>Realized net P&L · Local closing dates · {accountCurrency}</p>
            </header>

            {data.totalTrades === 0 ? (
                <p className="performance-charts__empty">
                    Add a completed trade to see performance charts.
                </p>
            ) : (
                <div
                    className="performance-charts__grid"
                    key={JSON.stringify([accountId, accountCurrency])}
                >
                    <PnlChart
                        title="Daily P&L"
                        description="By local closing day"
                        rows={data.daily}
                        currency={accountCurrency}
                        pageSize={30}
                        chronological
                        shortDate
                    />
                    <PnlChart
                        title="Monthly P&L"
                        description="Active trading months"
                        rows={data.monthly}
                        currency={accountCurrency}
                        pageSize={12}
                        chronological
                    />
                    <TradeDistribution rows={data.distribution} total={data.totalTrades} />
                    <PnlChart
                        title="Long vs Short Performance"
                        description="Net P&L and win rate by direction"
                        rows={data.directions}
                        currency={accountCurrency}
                        pageSize={2}
                        showTable
                    />
                    <div className="performance-charts__wide">
                        <PnlChart
                            title="Performance by Symbol"
                            description="Ranked by total net P&L"
                            rows={data.symbols}
                            currency={accountCurrency}
                            pageSize={10}
                            showTable
                            horizontal
                        />
                    </div>
                </div>
            )}
        </section>
    );
});
