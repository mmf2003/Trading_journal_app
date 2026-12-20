import { format } from "date-fns";
import { Link } from "react-router-dom";

import { useAppDispatch, useAppSelector } from "../../app/store/hooks";

import {
    selectAllTrades,
    selectTradesError,
    selectTradesLoaded,
    selectTradesLoading,
} from "../../entities/trade/model/selectors";

import { fetchTrades } from "../../entities/trade/model/tradesThunks";

import type { Trade } from "../../entities/trade/model/types";
import type { DateFormat } from "../../features/settings/model/types";

import "./TradesPage.css";

const dateFormats: Record<DateFormat, string> = {
    "DD/MM/YYYY": "dd/MM/yyyy",
    "MM/DD/YYYY": "MM/dd/yyyy",
    "YYYY-MM-DD": "yyyy-MM-dd",
};

function formatPnl(trade: Trade): string {
    const amount = trade.netPnl.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

    return `${trade.netPnl > 0 ? "+" : ""}${amount} ${trade.accountCurrency}`;
}

export function TradesPage() {
    const dispatch = useAppDispatch();

    const trades = useAppSelector(selectAllTrades);
    const isLoaded = useAppSelector(selectTradesLoaded);
    const isLoading = useAppSelector(selectTradesLoading);
    const error = useAppSelector(selectTradesError);

    const dateFormat = useAppSelector((state) => state.settings.dateFormat);

    return (
        <section className="trades-page">
            <header className="trades-page__header">
                <div>
                    <h2>Trading history</h2>
                    <p>Your complete trading history.</p>
                </div>

                <Link className="trades-page__button" to="/trades/new">
                    Add trade
                </Link>
            </header>

            {!isLoaded ? (
                error && !isLoading ? (
                    <div className="trades-page__notice" role="alert">
                        <p>{error}</p>
                        <button
                            className="trades-page__button"
                            type="button"
                            onClick={() => void dispatch(fetchTrades())}
                        >
                            Retry
                        </button>
                    </div>
                ) : (
                    <div className="trades-page__notice" role="status">
                        Loading trades...
                    </div>
                )
            ) : trades.length === 0 ? (
                <div className="trades-page__notice">
                    <h3>No trades yet</h3>
                    <p>Record your first completed trade to start your journal.</p>
                    <Link className="trades-page__button" to="/trades/new">
                        Create first trade
                    </Link>
                </div>
            ) : (
                <div className="trades-page__panel">
                    <p className="trades-page__count">
                        {trades.length} {trades.length === 1 ? "trade" : "trades"}
                    </p>

                    <div className="trades-page__table-wrapper">
                        <table className="trades-page__table" aria-label="Trading history">
                            <thead>
                                <tr>
                                    <th scope="col">Symbol</th>
                                    <th scope="col">Direction</th>
                                    <th scope="col">Closed at</th>
                                    <th scope="col">Net P&L</th>
                                    <th scope="col">R-Multiple</th>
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
                                                className={`trades-page__direction trades-page__direction--${trade.direction}`}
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
                                        <td className={`trades-page__pnl--${trade.result}`}>
                                            {formatPnl(trade)}
                                        </td>
                                        <td>
                                            {trade.rMultiple === null
                                                ? "—"
                                                : `${trade.rMultiple.toFixed(2)} R`}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </section>
    );
}
