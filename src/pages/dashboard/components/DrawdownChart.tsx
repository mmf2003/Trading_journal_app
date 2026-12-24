import { useMemo, useState } from "react";
import { format } from "date-fns";
import {
    Area,
    AreaChart,
    CartesianGrid,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import { useAppSelector } from "../../../app/store/hooks";
import { calculateDrawdown } from "../../../entities/analytics/lib/calculateDrawdown";
import { calculateEquityCurve } from "../../../entities/analytics/lib/calculateEquityCurve";
import type { AnalyticsScope } from "../../../entities/analytics/model/types";
import { selectAllTrades } from "../../../entities/trade/model/selectors";

import "./DrawdownChart.css";

type ChartMode = "amount" | "percent";

const numberFormat = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const axisFormat = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
});

const datePatterns = {
    "DD/MM/YYYY": "dd/MM/yyyy",
    "MM/DD/YYYY": "MM/dd/yyyy",
    "YYYY-MM-DD": "yyyy-MM-dd",
} as const;

function money(value: number | null, currency: string) {
    return value === null ? "—" : `${numberFormat.format(value)} ${currency}`;
}

function percentage(value: number | null) {
    return value === null ? "—" : `${numberFormat.format(value)}%`;
}

export function DrawdownChart({ scope }: { scope: AnalyticsScope }) {
    const trades = useAppSelector(selectAllTrades);
    const dateFormat = useAppSelector((state) => state.settings.dateFormat);
    const [mode, setMode] = useState<ChartMode>("amount");
    const { accountId, accountCurrency } = scope;

    const drawdown = useMemo(
        () => calculateDrawdown(calculateEquityCurve(trades, { accountId, accountCurrency })),
        [trades, accountId, accountCurrency],
    );

    const hasPercentage = drawdown.maxDrawdownPercent !== null;
    const activeMode = mode === "percent" && hasPercentage ? "percent" : "amount";

    const chartData = useMemo(
        () =>
            drawdown.points.map((point) => {
                const magnitude =
                    activeMode === "percent" ? point.drawdownPercent : point.drawdownAmount;

                return {
                    ...point,
                    value: magnitude === null ? null : magnitude === 0 ? 0 : -magnitude,
                };
            }),
        [drawdown.points, activeMode],
    );

    const maxMagnitude =
        activeMode === "percent" ? drawdown.maxDrawdownPercent : drawdown.maxDrawdown;

    return (
        <section className="drawdown-chart" aria-label="Drawdown analytics">
            <header className="drawdown-chart__header">
                <div>
                    <h3>Drawdown Analytics</h3>
                    <p>Decline from the highest recorded realized equity.</p>
                </div>

                {chartData.length > 0 && (
                    <div
                        className="drawdown-chart__switch"
                        role="group"
                        aria-label="Drawdown units"
                    >
                        <button
                            type="button"
                            aria-pressed={activeMode === "amount"}
                            onClick={() => setMode("amount")}
                        >
                            {accountCurrency}
                        </button>
                        <button
                            type="button"
                            aria-pressed={activeMode === "percent"}
                            disabled={!hasPercentage}
                            onClick={() => setMode("percent")}
                        >
                            %
                        </button>
                    </div>
                )}
            </header>

            <dl className="drawdown-chart__summary">
                <div>
                    <dt>Peak Equity</dt>
                    <dd>{money(drawdown.peakEquity, accountCurrency)}</dd>
                </div>
                <div>
                    <dt>Current Drawdown</dt>
                    <dd className={drawdown.currentDrawdown ? "drawdown-chart__loss" : undefined}>
                        {money(drawdown.currentDrawdown, accountCurrency)}
                    </dd>
                    <small>{percentage(drawdown.currentDrawdownPercent)}</small>
                </div>
                <div>
                    <dt>Max Drawdown</dt>
                    <dd className={drawdown.maxDrawdown ? "drawdown-chart__loss" : undefined}>
                        {money(drawdown.maxDrawdown, accountCurrency)}
                    </dd>
                    <small>{percentage(drawdown.maxDrawdownPercent)}</small>
                </div>
                <div>
                    <dt>Recovery Factor</dt>
                    <dd>
                        {drawdown.recoveryFactor === null
                            ? "—"
                            : numberFormat.format(drawdown.recoveryFactor)}
                    </dd>
                    <small>Net P&L / max drawdown</small>
                </div>
            </dl>

            {chartData.length === 0 ? (
                <p className="drawdown-chart__empty">
                    Add a completed trade to calculate drawdown.
                </p>
            ) : (
                <>
                    <div
                        className="drawdown-chart__plot"
                        aria-label={`Drawdown in ${activeMode === "percent" ? "percent" : accountCurrency}`}
                    >
                        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                            <AreaChart
                                data={chartData}
                                margin={{ top: 12, right: 16, bottom: 12, left: 0 }}
                                baseValue={0}
                                accessibilityLayer
                            >
                                <CartesianGrid stroke="#263449" strokeDasharray="4 4" />
                                <XAxis
                                    dataKey="index"
                                    tickFormatter={(index) => (index === 0 ? "Start" : `#${index}`)}
                                    tick={{ fill: "#94a3b8", fontSize: 12 }}
                                    axisLine={false}
                                    tickLine={false}
                                    minTickGap={24}
                                />
                                <YAxis
                                    domain={[(maxMagnitude ?? 0) > 0 ? "auto" : -1, 0]}
                                    tickFormatter={(value) =>
                                        `${axisFormat.format(value)}${activeMode === "percent" ? "%" : ""}`
                                    }
                                    tick={{ fill: "#94a3b8", fontSize: 12 }}
                                    axisLine={false}
                                    tickLine={false}
                                    width={66}
                                />
                                <ReferenceLine y={0} stroke="#64748b" strokeDasharray="5 5" />
                                <Tooltip
                                    contentStyle={{
                                        backgroundColor: "#0f172a",
                                        border: "1px solid #334155",
                                        borderRadius: 10,
                                    }}
                                    labelStyle={{ color: "#cbd5e1" }}
                                    itemStyle={{ color: "#f8fafc" }}
                                    labelFormatter={(label) => {
                                        const point = chartData[Number(label)];
                                        if (!point?.closedAt) return "Starting balance";
                                        return `#${point.index} · ${point.symbol} · ${format(
                                            new Date(point.closedAt),
                                            `${datePatterns[dateFormat]} HH:mm`,
                                        )}`;
                                    }}
                                    formatter={(value) =>
                                        activeMode === "percent"
                                            ? percentage(Number(value))
                                            : money(Number(value), accountCurrency)
                                    }
                                />
                                <Area
                                    dataKey="value"
                                    name="Drawdown"
                                    type="stepAfter"
                                    stroke="#fb7185"
                                    fill="#fb7185"
                                    fillOpacity={0.18}
                                    strokeWidth={2.5}
                                    connectNulls={false}
                                    isAnimationActive={false}
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>

                    <p className="drawdown-chart__note">
                        Closed trades only. Max amount and max percentage are measured
                        independently. Percentages require a positive peak; open positions and cash
                        flows are excluded.
                    </p>
                </>
            )}
        </section>
    );
}
