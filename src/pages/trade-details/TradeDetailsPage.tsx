import type { ReactNode } from "react";
import { format } from "date-fns";
import { Link, useParams } from "react-router-dom";

import { useAppDispatch, useAppSelector } from "../../app/store/hooks";

import {
    selectTradeById,
    selectTradesError,
    selectTradesLoaded,
    selectTradesLoading,
} from "../../entities/trade/model/selectors";

import { fetchTrades } from "../../entities/trade/model/tradesThunks";

import type { DateFormat } from "../../features/settings/model/types";

import "./TradeDetailsPage.css";

const dateFormats: Record<DateFormat, string> = {
    "DD/MM/YYYY": "dd/MM/yyyy",
    "MM/DD/YYYY": "MM/dd/yyyy",
    "YYYY-MM-DD": "yyyy-MM-dd",
};

function number(value: number) {
    return value.toLocaleString("en-US", {
        maximumFractionDigits: 8,
    });
}

function money(value: number | null, currency: string, signed = false) {
    if (value === null) return "—";

    const amount = value.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

    return `${signed && value > 0 ? "+" : ""}${amount} ${currency}`;
}

function percent(value: number | null) {
    return value === null ? "—" : `${value.toFixed(2)}%`;
}

function duration(minutes: number) {
    const rounded = Math.round(minutes);

    return `${Math.floor(rounded / 60)}h ${rounded % 60}m`;
}

function label(value?: string) {
    if (!value?.trim()) return "—";

    return value.replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Detail({ name, children }: { name: string; children: ReactNode }) {
    return (
        <div className="trade-details__row">
            <dt>{name}</dt>
            <dd>{children}</dd>
        </div>
    );
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="trade-details__card" aria-label={title}>
            <h3>{title}</h3>

            <dl>{children}</dl>
        </section>
    );
}

export function TradeDetailsPage() {
    const { id } = useParams<{ id: string }>();

    const dispatch = useAppDispatch();

    const trade = useAppSelector((state) => selectTradeById(state, id ?? ""));

    const isLoaded = useAppSelector(selectTradesLoaded);
    const isLoading = useAppSelector(selectTradesLoading);
    const error = useAppSelector(selectTradesError);
    const dateFormat = useAppSelector((state) => state.settings.dateFormat);

    const backLink = (
        <Link className="trade-details__back" to="/trades">
            ← Back to trades
        </Link>
    );

    if (!isLoaded) {
        return (
            <section className="trade-details">
                {backLink}

                <div className="trade-details__card">
                    {error && !isLoading ? (
                        <div role="alert">
                            <h2>Unable to load trade</h2>

                            <p>{error}</p>

                            <button
                                className="trade-details__button"
                                type="button"
                                onClick={() => void dispatch(fetchTrades())}
                            >
                                Retry
                            </button>
                        </div>
                    ) : (
                        <p role="status">Loading trade...</p>
                    )}
                </div>
            </section>
        );
    }

    if (!trade) {
        return (
            <section className="trade-details">
                {backLink}

                <div className="trade-details__card">
                    <h2>Trade not found</h2>

                    <p>This trade does not exist or has been removed.</p>
                </div>
            </section>
        );
    }

    const currency = trade.accountCurrency;

    const date = (value: string) => format(new Date(value), `${dateFormats[dateFormat]} HH:mm`);

    return (
        <section className="trade-details">
            {backLink}

            <header className="trade-details__header">
                <div>
                    <h2>{trade.symbol}</h2>

                    <p>Trade details · {date(trade.closedAt)}</p>
                </div>

                <div className="trade-details__badges">
                    <span className={`trade-details__badge trade-details--${trade.direction}`}>
                        {label(trade.direction)}
                    </span>

                    <span className={`trade-details__badge trade-details--${trade.result}`}>
                        {label(trade.result)}
                    </span>

                    <Link
                        className="trade-details__button trade-details__edit"
                        to={`/trades/${encodeURIComponent(trade.id)}/edit`}
                    >
                        Edit trade
                    </Link>
                </div>
            </header>

            <div className="trade-details__summary">
                <div className="trade-details__card">
                    <span>Net P&amp;L</span>

                    <strong className={`trade-details--${trade.result}`}>
                        {money(trade.netPnl, currency, true)}
                    </strong>
                </div>

                <div className="trade-details__card">
                    <span>Account return</span>

                    <strong>{percent(trade.resultPercent)}</strong>
                </div>

                <div className="trade-details__card">
                    <span>R-Multiple</span>

                    <strong>
                        {trade.rMultiple === null ? "—" : `${trade.rMultiple.toFixed(2)} R`}
                    </strong>
                </div>
            </div>

            <div className="trade-details__grid">
                <DetailSection title="Execution">
                    <Detail name="Entry price">{number(trade.entryPrice)}</Detail>

                    <Detail name="Exit price">{number(trade.exitPrice)}</Detail>

                    <Detail name="Position size">{number(trade.positionSize)} lots</Detail>

                    <Detail name="Contract size">{number(trade.contractSize)}</Detail>

                    <Detail name="Opened at">{date(trade.openedAt)}</Detail>

                    <Detail name="Closed at">{date(trade.closedAt)}</Detail>

                    <Detail name="Duration">{duration(trade.durationMinutes)}</Detail>
                </DetailSection>

                <DetailSection title="Financial result">
                    <Detail name="Gross P&L">{money(trade.grossPnl, currency, true)}</Detail>

                    <Detail name="Commission">{money(trade.commission, currency)}</Detail>

                    <Detail name="Swap">{money(trade.swap, currency, true)}</Detail>

                    <Detail name="Account balance at entry">
                        {money(trade.accountBalance, currency)}
                    </Detail>

                    <Detail name="Account currency">{currency}</Detail>

                    <Detail name="Conversion rate">{number(trade.conversionRate)}</Detail>
                </DetailSection>

                <DetailSection title="Risk management">
                    <Detail name="Stop loss">{number(trade.stopLoss)}</Detail>

                    <Detail name="Take profit">{number(trade.takeProfit)}</Detail>

                    <Detail name="Risk amount">{money(trade.riskAmount, currency)}</Detail>

                    <Detail name="Account risk">{percent(trade.riskPercent)}</Detail>

                    <Detail name="Planned reward">{money(trade.rewardAmount, currency)}</Detail>

                    <Detail name="Risk / reward">
                        {trade.riskReward === null ? "—" : `1:${trade.riskReward.toFixed(2)}`}
                    </Detail>
                </DetailSection>

                <DetailSection title="Strategy and psychology">
                    <Detail name="Strategy">{trade.strategy?.trim() || "—"}</Detail>

                    <Detail name="Setup">{trade.setup?.trim() || "—"}</Detail>

                    <Detail name="Session">{label(trade.session)}</Detail>

                    <Detail name="Emotion">
                        {trade.emotion === "fomo" ? "FOMO" : label(trade.emotion)}
                    </Detail>

                    <Detail name="Followed plan">
                        {trade.followedPlan === undefined ? "—" : trade.followedPlan ? "Yes" : "No"}
                    </Detail>
                </DetailSection>
            </div>

            <section className="trade-details__card" aria-label="Trade notes">
                <h3>Notes</h3>

                <p className="trade-details__notes">{trade.notes?.trim() || "No notes added."}</p>
            </section>
        </section>
    );
}
