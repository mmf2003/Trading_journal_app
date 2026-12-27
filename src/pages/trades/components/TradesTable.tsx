import { format } from "date-fns";
import { Link } from "react-router-dom";

import type { Trade } from "../../../entities/trade/model/types";
import type { DateFormat } from "../../../features/settings/model/types";

interface TradesTableProps {
    trades: readonly Trade[];
    dateFormat: DateFormat;
    compactMode?: boolean;
}

const dateFormats: Record<DateFormat, string> = {
    "DD/MM/YYYY": "dd/MM/yyyy",
    "MM/DD/YYYY": "MM/dd/yyyy",
    "YYYY-MM-DD": "yyyy-MM-dd",
};

const resultLabels = {
    win: "Win",
    loss: "Loss",
    breakeven: "Breakeven",
};

function formatNumber(value: number): string {
    return value.toLocaleString("en-US", { maximumFractionDigits: 8 });
}

function formatPnl(trade: Trade): string {
    const amount = trade.netPnl.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

    return `${trade.netPnl > 0 ? "+" : ""}${amount} ${trade.accountCurrency}`;
}

function formatDuration(minutes: number): string {
    const roundedMinutes = Math.round(minutes);
    const hours = Math.floor(roundedMinutes / 60);
    const remainder = roundedMinutes % 60;

    return hours > 0 ? `${hours}h ${remainder}m` : `${remainder}m`;
}

export function TradesTable({ trades, dateFormat, compactMode = false }: TradesTableProps) {
    return (
        <div
            className="trades-page__table-wrapper"
            role="region"
            aria-label="Trade table scroll area"
            tabIndex={0}
        >
            <table
                className="trades-page__table"
                aria-label="Trading history"
                data-compact={compactMode}
            >
                <thead>
                    <tr>
                        <th scope="col">Symbol</th>
                        <th scope="col">Direction</th>
                        <th scope="col">Closed at</th>
                        <th scope="col">Entry</th>
                        <th scope="col">Exit</th>
                        <th scope="col">Lots</th>
                        <th scope="col">Strategy</th>
                        <th scope="col">Result</th>
                        <th scope="col">Net P&amp;L</th>
                        <th scope="col">R-Multiple</th>
                        <th scope="col">Duration</th>
                        <th scope="col">Account</th>
                        <th scope="col">Actions</th>
                    </tr>
                </thead>

                <tbody>
                    {trades.map((trade) => (
                        <tr key={trade.id}>
                            <td>
                                <strong>{trade.symbol}</strong>
                            </td>
                            <td>
                                <span
                                    className={`trades-page__badge trades-page__badge--${trade.direction}`}
                                >
                                    {trade.direction === "long" ? "Long" : "Short"}
                                </span>
                            </td>
                            <td>
                                {format(
                                    new Date(trade.closedAt),
                                    `${dateFormats[dateFormat]} HH:mm`,
                                )}
                            </td>
                            <td>{formatNumber(trade.entryPrice)}</td>
                            <td>{formatNumber(trade.exitPrice)}</td>
                            <td>{formatNumber(trade.positionSize)}</td>
                            <td>{trade.strategy?.trim() || "—"}</td>
                            <td>
                                <span
                                    className={`trades-page__badge trades-page__badge--${trade.result}`}
                                >
                                    {resultLabels[trade.result]}
                                </span>
                            </td>
                            <td className={`trades-page__pnl--${trade.result}`}>
                                {formatPnl(trade)}
                            </td>
                            <td>
                                {trade.rMultiple === null ? "—" : `${trade.rMultiple.toFixed(2)} R`}
                            </td>
                            <td>{formatDuration(trade.durationMinutes)}</td>
                            <td>
                                {trade.accountId === "default-account"
                                    ? "Default account"
                                    : trade.accountId}
                            </td>
                            <td>
                                <Link
                                    className="trades-page__button trades-page__button--secondary"
                                    to={`/trades/${encodeURIComponent(trade.id)}`}
                                    aria-label={`View trade ${trade.symbol}`}
                                >
                                    View
                                </Link>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
