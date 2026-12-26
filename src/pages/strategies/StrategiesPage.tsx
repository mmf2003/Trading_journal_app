import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";

import { useAppDispatch, useAppSelector } from "../../app/store/hooks";
import { selectAnalyticsScopes } from "../../entities/analytics/model/selectors";
import type { AnalyticsScope, TradeAnalytics } from "../../entities/analytics/model/types";
import {
    buildStrategyReports,
    sortStrategyReports,
    type StrategyReport,
    type StrategySort,
} from "../../entities/strategy/lib/buildStrategyReports";
import { selectStrategiesState } from "../../entities/strategy/model/strategiesSlice";
import {
    addStrategy,
    editStrategy,
    fetchStrategies,
    removeStrategy,
} from "../../entities/strategy/model/strategiesThunks";
import {
    strategyNameKey,
    type Strategy,
    type StrategyInput,
} from "../../entities/strategy/model/strategySchema";
import {
    selectAllTrades,
    selectTradesError,
    selectTradesLoaded,
    selectTradesLoading,
} from "../../entities/trade/model/selectors";
import { fetchTrades } from "../../entities/trade/model/tradesThunks";
import { StrategyEditor } from "./components/StrategyEditor";

import "./StrategiesPage.css";

const number = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});
const money = (value: number | null, currency: string) =>
    value === null ? "—" : `${value > 0 ? "+" : ""}${number.format(value)} ${currency}`;
const percent = (value: number | null) => (value === null ? "—" : `${number.format(value)}%`);
const pf = (metrics: TradeAnalytics) =>
    metrics.profitFactorStatus === "unbounded"
        ? "∞"
        : metrics.profitFactor === null
          ? "—"
          : number.format(metrics.profitFactor);
const r = (value: number | null) => (value === null ? "—" : `${number.format(value)} R`);
const trend = (value: number) => (value > 0 ? "positive" : value < 0 ? "negative" : "neutral");
const scopeKey = (scope: AnalyticsScope) =>
    JSON.stringify([scope.accountId, scope.accountCurrency]);
const scopeLabel = (scope: AnalyticsScope) =>
    `${scope.accountId === "default-account" ? "Default account" : scope.accountId} · ${scope.accountCurrency}`;

type Editor = { kind: "create"; name: string } | { kind: "edit"; strategy: Strategy };

function ReviewChecklist({ strategy }: { strategy: Strategy }) {
    const [checked, setChecked] = useState<string[]>([]);
    return (
        <section className="strategy-library__subpanel" aria-label="Review checklist">
            <div className="strategy-library__heading">
                <h4>Trading checklist</h4>
                <span>
                    {checked.length} / {strategy.checklist.length}
                </span>
            </div>
            {strategy.checklist.length ? (
                <>
                    <progress
                        max={strategy.checklist.length}
                        value={checked.length}
                        aria-label="Review progress"
                    />
                    <ul className="strategy-library__checklist">
                        {strategy.checklist.map((item) => (
                            <li key={item}>
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={checked.includes(item)}
                                        onChange={(event) => {
                                            const next = event.target.checked;
                                            setChecked((previous) =>
                                                next
                                                    ? [...previous, item]
                                                    : previous.filter((value) => value !== item),
                                            );
                                        }}
                                    />
                                    <span>{item}</span>
                                </label>
                            </li>
                        ))}
                    </ul>
                    <button
                        type="button"
                        disabled={checked.length === 0}
                        onClick={() => setChecked([])}
                    >
                        Reset checklist
                    </button>
                    <p className="strategy-library__hint">
                        Review checks are temporary and are not saved to trades.
                    </p>
                </>
            ) : (
                <p>No checklist items yet.</p>
            )}
        </section>
    );
}

function StrategyDetails({
    row,
    currency,
    tradesLoaded,
    busy,
    onEdit,
    onCreate,
    onDelete,
}: {
    row: StrategyReport;
    currency: string;
    tradesLoaded: boolean;
    busy: boolean;
    onEdit: (strategy: Strategy) => void;
    onCreate: (name: string) => void;
    onDelete: (id: string) => Promise<void>;
}) {
    const [confirm, setConfirm] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const { strategy, metrics } = row;

    async function deletePlaybook() {
        if (!strategy || busy) return;
        setDeleteError(null);
        try {
            await onDelete(strategy.id);
            setConfirm(false);
        } catch (error) {
            setDeleteError(typeof error === "string" ? error : "Unable to delete playbook.");
        }
    }

    return (
        <section className="strategy-library__panel" aria-label="Selected strategy">
            <div className="strategy-library__heading">
                <div>
                    <h3>{row.label}</h3>
                    <p>
                        {strategy
                            ? "Saved playbook"
                            : "Recorded in trade history · no saved playbook"}
                    </p>
                </div>
                <div className="strategy-library__actions">
                    {strategy ? (
                        <>
                            <button type="button" disabled={busy} onClick={() => onEdit(strategy)}>
                                Edit playbook
                            </button>
                            <button
                                type="button"
                                className="strategy-library__danger"
                                disabled={busy || confirm}
                                onClick={() => {
                                    setConfirm(true);
                                    setDeleteError(null);
                                }}
                            >
                                Delete playbook
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            className="strategy-library__primary"
                            disabled={busy}
                            onClick={() => onCreate(row.label)}
                        >
                            Create playbook
                        </button>
                    )}
                </div>
            </div>
            {confirm && strategy && (
                <div
                    className="strategy-library__confirm"
                    role="group"
                    aria-label="Confirm deletion"
                >
                    <p>
                        Delete this playbook? Linked trade records and their strategy names will be
                        kept.
                    </p>
                    <div className="strategy-library__actions">
                        <button type="button" disabled={busy} onClick={() => setConfirm(false)}>
                            Keep playbook
                        </button>
                        <button
                            className="strategy-library__danger"
                            type="button"
                            disabled={busy}
                            onClick={() => void deletePlaybook()}
                        >
                            Confirm delete
                        </button>
                    </div>
                    {deleteError && (
                        <p className="strategy-library__error" role="alert">
                            {deleteError}
                        </p>
                    )}
                </div>
            )}
            {tradesLoaded ? (
                <dl className="strategy-library__metrics">
                    <div>
                        <dt>Net P&L</dt>
                        <dd className={`is-${trend(metrics.netPnl)}`}>
                            {money(metrics.netPnl, currency)}
                        </dd>
                    </div>
                    <div>
                        <dt>Trades</dt>
                        <dd>{metrics.totalTrades}</dd>
                    </div>
                    <div>
                        <dt>Win rate</dt>
                        <dd>{percent(metrics.winRate)}</dd>
                    </div>
                    <div>
                        <dt>Profit factor</dt>
                        <dd>{pf(metrics)}</dd>
                    </div>
                    <div>
                        <dt>Expectancy</dt>
                        <dd>{money(metrics.expectancy, currency)}</dd>
                    </div>
                    <div>
                        <dt>Average R</dt>
                        <dd>{r(metrics.averageRMultiple)}</dd>
                    </div>
                </dl>
            ) : (
                <p>Trade statistics are not available yet.</p>
            )}
            {strategy && (
                <>
                    <section className="strategy-library__subpanel">
                        <h4>Description</h4>
                        <p className="strategy-library__preserve">
                            {strategy.description || "No description."}
                        </p>
                    </section>
                    <div className="strategy-library__rules">
                        <section className="strategy-library__subpanel">
                            <h4>Entry rules</h4>
                            <p className="strategy-library__preserve">
                                {strategy.entryRules || "No entry rules."}
                            </p>
                        </section>
                        <section className="strategy-library__subpanel">
                            <h4>Exit rules</h4>
                            <p className="strategy-library__preserve">
                                {strategy.exitRules || "No exit rules."}
                            </p>
                        </section>
                    </div>
                    <ReviewChecklist
                        key={`${strategy.id}:${strategy.updatedAt}`}
                        strategy={strategy}
                    />
                </>
            )}
            {tradesLoaded && (
                <section className="strategy-library__subpanel">
                    <div className="strategy-library__heading">
                        <h4>Latest linked trades</h4>
                        <span>
                            {Math.min(10, row.trades.length)} of {row.trades.length}
                        </span>
                    </div>
                    {row.trades.length ? (
                        <div
                            className="strategy-library__table-scroll"
                            role="region"
                            aria-label="Scrollable linked trades"
                            tabIndex={0}
                        >
                            <table aria-label="Linked trades">
                                <thead>
                                    <tr>
                                        <th scope="col">Symbol</th>
                                        <th scope="col">Closed (local)</th>
                                        <th scope="col">Net P&L</th>
                                        <th scope="col">Details</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {row.trades
                                        .slice(-10)
                                        .reverse()
                                        .map((trade) => (
                                            <tr key={trade.id}>
                                                <th scope="row">{trade.symbol}</th>
                                                <td>
                                                    {format(
                                                        new Date(trade.closedAt),
                                                        "dd MMM yyyy HH:mm",
                                                    )}
                                                </td>
                                                <td className={`is-${trend(trade.netPnl)}`}>
                                                    {money(trade.netPnl, currency)}
                                                </td>
                                                <td>
                                                    <Link
                                                        to={`/trades/${encodeURIComponent(trade.id)}`}
                                                    >
                                                        View trade
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p>No matching trades in this account.</p>
                    )}
                </section>
            )}
        </section>
    );
}

export function StrategiesPage() {
    const dispatch = useAppDispatch();
    const catalog = useAppSelector(selectStrategiesState);
    const trades = useAppSelector(selectAllTrades);
    const scopes = useAppSelector(selectAnalyticsScopes);
    const settingsCurrency = useAppSelector((state) => state.settings.currency);
    const tradesLoaded = useAppSelector(selectTradesLoaded);
    const tradesLoading = useAppSelector(selectTradesLoading);
    const tradesError = useAppSelector(selectTradesError);
    const [scopeSelection, setScopeSelection] = useState<AnalyticsScope | null>(null);
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [editor, setEditor] = useState<Editor | null>(null);
    const [sort, setSort] = useState<StrategySort>("pnl");
    const [query, setQuery] = useState("");
    const [page, setPage] = useState(0);

    useEffect(() => {
        if (catalog.status === "idle") void dispatch(fetchStrategies());
    }, [dispatch, catalog.status]);

    const defaultScope = { accountId: "default-account", accountCurrency: settingsCurrency };
    const scope =
        scopeSelection ??
        scopes.find((item) => scopeKey(item) === scopeKey(defaultScope)) ??
        scopes[0] ??
        defaultScope;
    const options = scopes.some((item) => scopeKey(item) === scopeKey(scope))
        ? scopes
        : [...scopes, scope];
    const { accountId, accountCurrency: currency } = scope;
    const report = useMemo(
        () =>
            buildStrategyReports(catalog.items, tradesLoaded ? trades : [], {
                accountId,
                accountCurrency: currency,
            }),
        [catalog.items, trades, tradesLoaded, accountId, currency],
    );
    const sorted = useMemo(
        () =>
            sortStrategyReports(
                report.rows.filter((row) => row.key.includes(strategyNameKey(query))),
                tradesLoaded ? sort : "name",
            ),
        [report.rows, sort, query, tradesLoaded],
    );
    const selected = report.rows.find((row) => row.key === selectedKey);
    const size = 10;
    const currentPage = Math.min(page, Math.max(0, Math.ceil(sorted.length / size) - 1));
    const busy = catalog.status === "loading";

    function openCreate(name = "") {
        setEditor({ kind: "create", name });
    }
    async function save(input: StrategyInput) {
        if (!editor) return;
        if (editor.kind === "create") {
            const created = await dispatch(addStrategy(input)).unwrap();
            setSelectedKey(strategyNameKey(created.name));
            setQuery("");
            setPage(0);
        } else {
            const { description, entryRules, exitRules, checklist } = input;
            await dispatch(
                editStrategy({
                    id: editor.strategy.id,
                    changes: { description, entryRules, exitRules, checklist },
                }),
            ).unwrap();
        }
        setEditor(null);
    }

    return (
        <section className="strategy-library" aria-label="Strategy library">
            <header className="strategy-library__heading">
                <div>
                    <h2>Strategies & playbook</h2>
                    <p>Build trading rules and compare recorded performance.</p>
                </div>
                <button
                    type="button"
                    className="strategy-library__primary"
                    disabled={!catalog.isLoaded || busy || Boolean(editor)}
                    onClick={() => openCreate()}
                >
                    New strategy
                </button>
            </header>
            {!catalog.isLoaded ? (
                catalog.error && !busy ? (
                    <div className="strategy-library__panel" role="alert">
                        <p>{catalog.error}</p>
                        <button type="button" onClick={() => void dispatch(fetchStrategies())}>
                            Retry strategies
                        </button>
                    </div>
                ) : (
                    <div className="strategy-library__panel" role="status">
                        Loading playbooks...
                    </div>
                )
            ) : (
                <>
                    {busy && <p role="status">Updating playbooks...</p>}
                    {catalog.error && !busy && !editor && (
                        <div className="strategy-library__panel" role="alert">
                            <p>{catalog.error}</p>
                            <button type="button" onClick={() => void dispatch(fetchStrategies())}>
                                Refresh strategies
                            </button>
                        </div>
                    )}
                    {tradesLoading && <p role="status">Updating trade statistics...</p>}
                    {tradesError && !tradesLoading && (
                        <div className="strategy-library__panel" role="alert">
                            <p>
                                {tradesLoaded
                                    ? "Last available trade results: "
                                    : "Unable to load trades: "}
                                {tradesError}
                            </p>
                            <button type="button" onClick={() => void dispatch(fetchTrades())}>
                                Retry trades
                            </button>
                        </div>
                    )}
                    {editor && (
                        <StrategyEditor
                            key={editor.kind === "edit" ? editor.strategy.id : editor.name}
                            existing={editor.kind === "edit" ? editor.strategy : undefined}
                            initialName={editor.kind === "create" ? editor.name : undefined}
                            busy={busy}
                            onSave={save}
                            onCancel={() => setEditor(null)}
                        />
                    )}
                    <section className="strategy-library__panel" aria-label="Strategy comparison">
                        <div className="strategy-library__filters">
                            <label>
                                Account / currency
                                <select
                                    value={scopeKey(scope)}
                                    onChange={(event) => {
                                        const next = options.find(
                                            (item) => scopeKey(item) === event.target.value,
                                        );
                                        if (next) {
                                            setScopeSelection(next);
                                            setPage(0);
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
                            <label>
                                Search strategies
                                <input
                                    type="search"
                                    value={query}
                                    onChange={(event) => {
                                        setQuery(event.target.value);
                                        setPage(0);
                                    }}
                                />
                            </label>
                            <label>
                                Sort by
                                <select
                                    value={tradesLoaded ? sort : "name"}
                                    disabled={!tradesLoaded}
                                    onChange={(event) => {
                                        setSort(event.target.value as StrategySort);
                                        setPage(0);
                                    }}
                                >
                                    <option value="pnl">Net P&L</option>
                                    <option value="name">Name</option>
                                    <option value="count">Trade count</option>
                                    <option value="win-rate">Win rate</option>
                                </select>
                            </label>
                        </div>
                        <p>
                            {catalog.items.length} saved playbooks
                            {tradesLoaded
                                ? ` · ${report.unassigned} trades without a strategy in this account`
                                : " · Trade statistics unavailable"}
                        </p>
                        {sorted.length === 0 ? (
                            <p className="strategy-library__empty">
                                {query.trim()
                                    ? "No strategies match your search."
                                    : "No strategies yet. Create a playbook or record a trade with a strategy name."}
                            </p>
                        ) : (
                            <>
                                <div
                                    className="strategy-library__table-scroll"
                                    role="region"
                                    aria-label="Scrollable strategy comparison"
                                    tabIndex={0}
                                >
                                    <table aria-label="Strategy comparison">
                                        <thead>
                                            <tr>
                                                <th scope="col">Strategy</th>
                                                <th scope="col">Trades</th>
                                                <th scope="col">Net P&L</th>
                                                <th scope="col">Win rate</th>
                                                <th scope="col">Profit factor</th>
                                                <th scope="col">Expectancy</th>
                                                <th scope="col">Average R</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {sorted
                                                .slice(currentPage * size, (currentPage + 1) * size)
                                                .map((row) => (
                                                    <tr key={row.key}>
                                                        <th scope="row">
                                                            <button
                                                                type="button"
                                                                className="strategy-library__name"
                                                                aria-pressed={
                                                                    selectedKey === row.key
                                                                }
                                                                disabled={Boolean(editor)}
                                                                onClick={() =>
                                                                    setSelectedKey(row.key)
                                                                }
                                                            >
                                                                {row.label}
                                                            </button>
                                                            <span className="strategy-library__kind">
                                                                {row.strategy
                                                                    ? "Playbook"
                                                                    : "History only"}
                                                            </span>
                                                        </th>
                                                        <td>
                                                            {tradesLoaded
                                                                ? row.metrics.totalTrades
                                                                : "—"}
                                                        </td>
                                                        <td
                                                            className={
                                                                tradesLoaded
                                                                    ? `is-${trend(row.metrics.netPnl)}`
                                                                    : undefined
                                                            }
                                                        >
                                                            {tradesLoaded
                                                                ? money(
                                                                      row.metrics.netPnl,
                                                                      currency,
                                                                  )
                                                                : "—"}
                                                        </td>
                                                        <td>
                                                            {tradesLoaded
                                                                ? percent(row.metrics.winRate)
                                                                : "—"}
                                                        </td>
                                                        <td>
                                                            {tradesLoaded ? pf(row.metrics) : "—"}
                                                        </td>
                                                        <td>
                                                            {tradesLoaded
                                                                ? money(
                                                                      row.metrics.expectancy,
                                                                      currency,
                                                                  )
                                                                : "—"}
                                                        </td>
                                                        <td>
                                                            {tradesLoaded
                                                                ? r(row.metrics.averageRMultiple)
                                                                : "—"}
                                                        </td>
                                                    </tr>
                                                ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="strategy-library__heading strategy-library__pagination">
                                    <span>
                                        Strategies {currentPage * size + 1}–
                                        {Math.min((currentPage + 1) * size, sorted.length)} of{" "}
                                        {sorted.length}
                                    </span>
                                    <div className="strategy-library__actions">
                                        <button
                                            type="button"
                                            disabled={currentPage === 0}
                                            onClick={() => setPage(currentPage - 1)}
                                        >
                                            Previous
                                        </button>
                                        <button
                                            type="button"
                                            disabled={(currentPage + 1) * size >= sorted.length}
                                            onClick={() => setPage(currentPage + 1)}
                                        >
                                            Next
                                        </button>
                                    </div>
                                </div>
                                <p className="strategy-library__hint">
                                    Name matching ignores case and extra spaces. ∞ means gains
                                    without losses; — means unavailable. Small samples do not
                                    establish an edge.
                                </p>
                            </>
                        )}
                    </section>
                    {!editor && selected && (
                        <StrategyDetails
                            key={`${selected.key}:${selected.strategy?.id ?? "history"}`}
                            row={selected}
                            currency={currency}
                            tradesLoaded={tradesLoaded}
                            busy={busy}
                            onEdit={(strategy) => setEditor({ kind: "edit", strategy })}
                            onCreate={openCreate}
                            onDelete={async (id) => {
                                await dispatch(removeStrategy(id)).unwrap();
                            }}
                        />
                    )}
                    {!editor && !selected && report.rows.length > 0 && (
                        <div className="strategy-library__panel strategy-library__empty">
                            Select a strategy to view its playbook and trades.
                        </div>
                    )}
                </>
            )}
        </section>
    );
}
