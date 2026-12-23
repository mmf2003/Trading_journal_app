import { Link, useParams } from "react-router-dom";

import { useAppDispatch, useAppSelector } from "../../app/store/hooks";

import {
    selectTradeById,
    selectTradesError,
    selectTradesLoaded,
    selectTradesLoading,
} from "../../entities/trade/model/selectors";

import { fetchTrades } from "../../entities/trade/model/tradesThunks";

import { TradeForm } from "../../features/create-trade/TradeForm";

import "../trade-details/TradeDetailsPage.css";

export function TradeEditPage() {
    const { id } = useParams<{ id: string }>();

    const dispatch = useAppDispatch();

    const trade = useAppSelector((state) => selectTradeById(state, id ?? ""));

    const isLoaded = useAppSelector(selectTradesLoaded);
    const isLoading = useAppSelector(selectTradesLoading);
    const error = useAppSelector(selectTradesError);

    if (!isLoaded || !trade) {
        return (
            <section className="trade-details">
                <Link className="trade-details__back" to="/trades">
                    ← Back to trades
                </Link>

                <div className="trade-details__card">
                    {!isLoaded ? (
                        error && !isLoading ? (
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
                        )
                    ) : (
                        <>
                            <h2>Trade not found</h2>

                            <p>This trade does not exist or has been removed.</p>
                        </>
                    )}
                </div>
            </section>
        );
    }

    return <TradeForm key={trade.id} trade={trade} />;
}
