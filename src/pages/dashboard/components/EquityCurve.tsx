import { useMemo } from "react";
import { format } from "date-fns";
import {
    CartesianGrid,
    Line,
    LineChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import { useAppSelector } from "../../../app/store/hooks";
import { calculateEquityCurve } from "../../../entities/analytics/lib/calculateEquityCurve";
import type { AnalyticsScope } from "../../../entities/analytics/model/types";
import { selectAllTrades } from "../../../entities/trade/model/selectors";

import "./EquityCurve.css";

const moneyFormat = new Intl.NumberFormat("en-US", {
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

function money(value: number | null, currency: string, signed = false) {
    if (value === null) return "—";
    const prefix = signed && value > 0 ? "+" : "";
    return `${prefix}${moneyFormat.format(value)} ${currency}`;
}

export function EquityCurve({ scope }: { scope: AnalyticsScope }) {
    const trades = useAppSelector(selectAllTrades);
    const dateFormat = useAppSelector((state) => state.settings.dateFormat);
    const { accountId, accountCurrency } = scope;

    const curve = useMemo(
        () => calculateEquityCurve(trades, { accountId, accountCurrency }),
        [trades, accountId, accountCurrency],
    );

    const color =
        curve.cumulativePnl > 0 ? "#34d399" : curve.cumulativePnl < 0 ? "#fb7185" : "#60a5fa";

    return (
        <section className="equity-curve" aria-label="Equity curve">
            <header>
                <h3>Equity Curve</h3>
                <p>Recorded balance and realized net P&L by trade closure.</p>
            </header>

            <dl className="equity-curve__summary">
                <div>
                    <dt>Starting Balance</dt>
                    <dd>{money(curve.startingBalance, accountCurrency)}</dd>
                </div>
                <div>
                    <dt>Current Equity</dt>
                    <dd>{money(curve.currentEquity, accountCurrency)}</dd>
                </div>
                <div>
                    <dt>Cumulative P&L</dt>
                    <dd style={{ color }}>{money(curve.cumulativePnl, accountCurrency, true)}</dd>
                </div>
            </dl>

            {curve.points.length === 0 ? (
                <p className="equity-curve__empty">
                    Add a completed trade to build your equity curve.
                </p>
            ) : (
                <>
                    <div className="equity-curve__chart">
                        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                            <LineChart
                                data={curve.points}
                                margin={{ top: 12, right: 16, bottom: 12, left: 0 }}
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
                                    domain={["auto", "auto"]}
                                    tickFormatter={(value) => axisFormat.format(value)}
                                    tick={{ fill: "#94a3b8", fontSize: 12 }}
                                    axisLine={false}
                                    tickLine={false}
                                    width={66}
                                />
                                <ReferenceLine
                                    y={curve.startingBalance ?? 0}
                                    stroke="#64748b"
                                    strokeDasharray="5 5"
                                />
                                <Tooltip
                                    contentStyle={{
                                        backgroundColor: "#0f172a",
                                        border: "1px solid #334155",
                                        borderRadius: 10,
                                    }}
                                    labelStyle={{ color: "#cbd5e1" }}
                                    itemStyle={{ color: "#f8fafc" }}
                                    labelFormatter={(label) => {
                                        const point = curve.points[Number(label)];
                                        if (!point?.closedAt) return "Starting balance";
                                        return `#${point.index} · ${point.symbol} · ${format(
                                            new Date(point.closedAt),
                                            `${datePatterns[dateFormat]} HH:mm`,
                                        )}`;
                                    }}
                                    formatter={(value) => money(Number(value), accountCurrency)}
                                />
                                <Line
                                    dataKey="equity"
                                    name="Equity"
                                    type="stepAfter"
                                    stroke={color}
                                    strokeWidth={3}
                                    dot={false}
                                    activeDot={{ r: 5 }}
                                    isAnimationActive={false}
                                />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                    <p className="equity-curve__note">
                        Based on the earliest recorded trade balance. Excludes open positions,
                        deposits and withdrawals.
                    </p>
                </>
            )}
        </section>
    );
}
