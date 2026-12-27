import { useMemo, useState } from "react";

import { Link } from "react-router-dom";
import { ClipboardList } from "lucide-react";

import { useAppDispatch, useAppSelector } from "../../app/store/hooks";

import {
    DEFAULT_TRADE_FILTERS,
    getFilteredAndSortedTrades,
    getTradeStrategies,
} from "../../entities/trade/lib/tradeFilters";

import {
    selectAllTrades,
    selectTradesError,
    selectTradesLoaded,
    selectTradesLoading,
} from "../../entities/trade/model/selectors";

import { fetchTrades } from "../../entities/trade/model/tradesThunks";

import type {
    TradeFilters,
    TradeSortDirection,
    TradeSortField,
} from "../../entities/trade/model/types";

import { TradeFiltersPanel } from "./components/TradeFiltersPanel";

import { TradesTable } from "./components/TradesTable";

import "./TradesPage.css";

const PAGE_SIZES = [10, 25, 50];

export function TradesPage() {
    const dispatch = useAppDispatch();

    // Redux state.

    const trades = useAppSelector(selectAllTrades);

    const isLoaded = useAppSelector(selectTradesLoaded);

    const isLoading = useAppSelector(selectTradesLoading);

    const error = useAppSelector(selectTradesError);

    const dateFormat = useAppSelector((state) => state.settings.dateFormat);
    const compactMode = useAppSelector((state) => state.settings.compactMode);

    // Filters and sorting.

    const [filters, setFilters] = useState<TradeFilters>({
        ...DEFAULT_TRADE_FILTERS,
    });

    const [sortField, setSortField] = useState<TradeSortField>("closedAt");

    const [sortDirection, setSortDirection] = useState<TradeSortDirection>("desc");

    // Pagination.

    const [page, setPage] = useState(1);

    const [pageSize, setPageSize] = useState(10);

    // Available strategies.

    const strategies = useMemo(() => getTradeStrategies(trades), [trades]);

    // Filtered and sorted trades.

    const matchingTrades = useMemo(
        () => getFilteredAndSortedTrades(trades, filters, sortField, sortDirection),
        [trades, filters, sortField, sortDirection],
    );

    // Pagination calculations.

    const totalPages = Math.max(1, Math.ceil(matchingTrades.length / pageSize));

    const currentPage = Math.min(page, totalPages);

    const startIndex = (currentPage - 1) * pageSize;

    const visibleTrades = matchingTrades.slice(startIndex, startIndex + pageSize);

    // Filter handlers.

    function handleFilterChange(changes: Partial<TradeFilters>) {
        setFilters((current) => ({
            ...current,
            ...changes,
        }));

        setPage(1);
    }

    function handleResetFilters() {
        setFilters({
            ...DEFAULT_TRADE_FILTERS,
        });

        setPage(1);
    }

    // Sorting handlers.

    function handleSortFieldChange(field: TradeSortField) {
        setSortField(field);

        setPage(1);
    }

    function handleSortDirectionChange(direction: TradeSortDirection) {
        setSortDirection(direction);

        setPage(1);
    }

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
                    <ClipboardList
                        className="trades-page__empty-icon"
                        size={32}
                        aria-hidden="true"
                    />
                    <h3>No trades yet</h3>

                    <p>Record your first completed trade to start your journal.</p>

                    <Link className="trades-page__button" to="/trades/new">
                        Create first trade
                    </Link>
                </div>
            ) : (
                <>
                    {/* Filters and sorting */}

                    <TradeFiltersPanel
                        filters={filters}
                        strategies={strategies}
                        sortField={sortField}
                        sortDirection={sortDirection}
                        onFilterChange={handleFilterChange}
                        onSortFieldChange={handleSortFieldChange}
                        onSortDirectionChange={handleSortDirectionChange}
                        onReset={handleResetFilters}
                    />

                    {/* Trading history panel */}

                    <div className="trades-page__panel">
                        <div className="trades-page__toolbar">
                            <p className="trades-page__count" role="status">
                                {matchingTrades.length} of {trades.length} trades
                            </p>

                            <label className="trades-page__page-size">
                                Rows per page
                                <select
                                    value={pageSize}
                                    onChange={(event) => {
                                        setPageSize(Number(event.target.value));

                                        setPage(1);
                                    }}
                                >
                                    {PAGE_SIZES.map((size) => (
                                        <option key={size} value={size}>
                                            {size}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>

                        {matchingTrades.length === 0 ? (
                            <div className="trades-page__notice trades-page__notice--inline">
                                <h3>No matching trades</h3>

                                <p>Try adjusting your search or filters.</p>
                            </div>
                        ) : (
                            <>
                                {/* Paginated trades table */}

                                <TradesTable
                                    trades={visibleTrades}
                                    dateFormat={dateFormat}
                                    compactMode={compactMode}
                                />

                                {/* Pagination */}

                                <div className="trades-page__pagination">
                                    <p>
                                        Showing {startIndex + 1}–{startIndex + visibleTrades.length}{" "}
                                        of {matchingTrades.length} trades
                                    </p>

                                    <nav
                                        className="trades-page__pagination-controls"
                                        aria-label="Trade pagination"
                                    >
                                        <button
                                            className="trades-page__button trades-page__button--secondary"
                                            type="button"
                                            disabled={currentPage === 1}
                                            onClick={() => setPage(currentPage - 1)}
                                        >
                                            Previous
                                        </button>

                                        <span>
                                            Page {currentPage} of {totalPages}
                                        </span>

                                        <button
                                            className="trades-page__button trades-page__button--secondary"
                                            type="button"
                                            disabled={currentPage === totalPages}
                                            onClick={() => setPage(currentPage + 1)}
                                        >
                                            Next
                                        </button>
                                    </nav>
                                </div>
                            </>
                        )}
                    </div>
                </>
            )}
        </section>
    );
}
