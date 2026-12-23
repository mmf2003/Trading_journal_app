import type {
    TradeFilters,
    TradeSortDirection,
    TradeSortField,
} from "../../../entities/trade/model/types";

interface TradeFiltersPanelProps {
    filters: TradeFilters;
    strategies: string[];
    sortField: TradeSortField;
    sortDirection: TradeSortDirection;

    onFilterChange: (changes: Partial<TradeFilters>) => void;

    onSortFieldChange: (field: TradeSortField) => void;

    onSortDirectionChange: (direction: TradeSortDirection) => void;

    onReset: () => void;
}

export function TradeFiltersPanel({
    filters,
    strategies,
    sortField,
    sortDirection,
    onFilterChange,
    onSortFieldChange,
    onSortDirectionChange,
    onReset,
}: TradeFiltersPanelProps) {
    const invalidRange =
        Boolean(filters.dateFrom && filters.dateTo) && filters.dateFrom > filters.dateTo;

    return (
        <div className="trades-page__filters trades-page__panel">
            <div className="trades-page__filters-header">
                <h3>Filters</h3>

                <button
                    className="trades-page__button trades-page__button--secondary"
                    type="button"
                    onClick={onReset}
                >
                    Reset filters
                </button>
            </div>

            <div className="trades-page__filters-grid">
                <label className="trades-page__field">
                    Search symbol
                    <input
                        type="search"
                        placeholder="XAUUSD, EURUSD..."
                        value={filters.search}
                        onChange={(event) =>
                            onFilterChange({
                                search: event.target.value,
                            })
                        }
                    />
                </label>

                <label className="trades-page__field">
                    Direction
                    <select
                        value={filters.direction}
                        onChange={(event) =>
                            onFilterChange({
                                direction: event.target.value as TradeFilters["direction"],
                            })
                        }
                    >
                        <option value="all">All directions</option>

                        <option value="long">Long</option>

                        <option value="short">Short</option>
                    </select>
                </label>

                <label className="trades-page__field">
                    Result
                    <select
                        value={filters.result}
                        onChange={(event) =>
                            onFilterChange({
                                result: event.target.value as TradeFilters["result"],
                            })
                        }
                    >
                        <option value="all">All results</option>

                        <option value="win">Win</option>

                        <option value="loss">Loss</option>

                        <option value="breakeven">Breakeven</option>
                    </select>
                </label>

                <label className="trades-page__field">
                    Strategy
                    <select
                        value={filters.strategy}
                        onChange={(event) =>
                            onFilterChange({
                                strategy: event.target.value,
                            })
                        }
                    >
                        <option value="">All strategies</option>

                        {strategies.map((strategy) => (
                            <option key={strategy} value={strategy}>
                                {strategy}
                            </option>
                        ))}
                    </select>
                </label>

                <label className="trades-page__field">
                    Closed from
                    <input
                        type="date"
                        value={filters.dateFrom}
                        aria-invalid={invalidRange}
                        onChange={(event) =>
                            onFilterChange({
                                dateFrom: event.target.value,
                            })
                        }
                    />
                </label>

                <label className="trades-page__field">
                    Closed to
                    <input
                        type="date"
                        value={filters.dateTo}
                        aria-invalid={invalidRange}
                        onChange={(event) =>
                            onFilterChange({
                                dateTo: event.target.value,
                            })
                        }
                    />
                </label>

                <label className="trades-page__field">
                    Sort by
                    <select
                        value={sortField}
                        onChange={(event) =>
                            onSortFieldChange(event.target.value as TradeSortField)
                        }
                    >
                        <option value="closedAt">Closing date</option>

                        <option value="openedAt">Opening date</option>

                        <option value="symbol">Symbol</option>

                        <option value="netPnl">Net P&amp;L (by currency)</option>

                        <option value="rMultiple">R-Multiple</option>

                        <option value="durationMinutes">Duration</option>
                    </select>
                </label>

                <label className="trades-page__field">
                    Order
                    <select
                        value={sortDirection}
                        onChange={(event) =>
                            onSortDirectionChange(event.target.value as TradeSortDirection)
                        }
                    >
                        <option value="desc">Descending</option>

                        <option value="asc">Ascending</option>
                    </select>
                </label>
            </div>

            {invalidRange && (
                <p className="trades-page__error" role="alert">
                    Start date must be on or before end date.
                </p>
            )}
        </div>
    );
}
