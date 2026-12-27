import { useRef, useState, type ChangeEvent } from "react";
import { Database, Download, Upload, FlaskConical } from "lucide-react";

import { useAppDispatch, useAppSelector, useAppStore } from "../../../app/store/hooks";
import { selectTradesLoading } from "../../../entities/trade/model/selectors";
import { selectStrategiesState } from "../../../entities/strategy/model/strategiesSlice";
import { env } from "../../../shared/config/env";
import { checkBackupSize, serializeBackup } from "../model/backupSchema";
import { journalRestored } from "../model/journalRestored";
import {
    createJournalBackup,
    prepareJournalImport,
    readTradesForCsv,
    restoreJournal,
    type ImportPlan,
} from "../lib/journalBackup";
import { createDemoBackup, DEMO_ACCOUNT_ID } from "../lib/demoBackup";
import { tradesToCsv } from "../lib/tradesCsv";
import { downloadFile } from "../lib/downloadFile";

import "./DataManagementPanel.css";

const filenameDate = () => new Date().toISOString().slice(0, 10);

function message(error: unknown): string {
    return error instanceof Error ? error.message : "Unable to complete the operation.";
}

function readFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
            typeof reader.result === "string"
                ? resolve(reader.result)
                : reject(new Error("Unable to read backup."));
        reader.onerror = () => reject(new Error("Unable to read backup."));
        reader.onabort = () => reject(new Error("Backup read cancelled."));
        reader.readAsText(file);
    });
}

export function DataManagementPanel() {
    const dispatch = useAppDispatch();
    const store = useAppStore();
    const settings = useAppSelector((state) => state.settings);
    const tradesLoading = useAppSelector(selectTradesLoading);
    const strategiesLoading = useAppSelector(selectStrategiesState).status === "loading";
    const [busy, setBusy] = useState(false);
    const lock = useRef(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [plan, setPlan] = useState<ImportPlan | null>(null);
    const [filename, setFilename] = useState("");
    const [includeSettings, setIncludeSettings] = useState(false);
    const [isDemoPlan, setIsDemoPlan] = useState(false);
    const local = env.apiMode === "local";
    const disabled = busy || tradesLoading || strategiesLoading || !local;

    function canCommit() {
        const state = store.getState();
        return (
            state.trades.status !== "loading" && selectStrategiesState(state).status !== "loading"
        );
    }

    function begin() {
        if (disabled || lock.current || !canCommit()) return false;
        lock.current = true;
        setBusy(true);
        setError(null);
        setSuccess(null);
        return true;
    }

    function end() {
        lock.current = false;
        setBusy(false);
    }

    function exportCsv() {
        if (!begin()) return;
        try {
            const trades = readTradesForCsv();
            downloadFile(
                tradesToCsv(trades),
                `trading-journal-trades-${filenameDate()}.csv`,
                "text/csv;charset=utf-8",
            );
            setSuccess(`CSV prepared: ${trades.length} trades.`);
        } catch (error) {
            setError(message(error));
        } finally {
            end();
        }
    }

    async function exportJson() {
        if (!begin()) return;
        try {
            const backup = await createJournalBackup(settings);
            downloadFile(
                serializeBackup(backup),
                `trading-journal-backup-${filenameDate()}.json`,
                "application/json;charset=utf-8",
            );
            setSuccess(
                `Backup prepared: ${backup.trades.length} trades and ${backup.strategies.length} strategies.`,
            );
        } catch (error) {
            setError(message(error));
        } finally {
            end();
        }
    }

    function clearPreview() {
        setPlan(null);
        setFilename("");
        setIncludeSettings(false);
        setIsDemoPlan(false);
    }

    function previewDemo() {
        if (!begin()) return;
        clearPreview();
        try {
            const currentSettings = store.getState().settings;
            const backup = createDemoBackup(currentSettings);
            const prepared = prepareJournalImport(serializeBackup(backup), currentSettings);
            setPlan(prepared);
            setFilename("Synthetic demo dataset (v1)");
            setIsDemoPlan(true);
        } catch (error) {
            setError(message(error));
        } finally {
            end();
        }
    }

    async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file || !begin()) return;
        clearPreview();
        try {
            checkBackupSize(file.size);
            const text = await readFile(file);
            const prepared = prepareJournalImport(text, store.getState().settings);
            setPlan(prepared);
            setFilename(file.name);
        } catch (error) {
            setError(message(error));
        } finally {
            end();
        }
    }

    async function confirmImport() {
        if (!plan || !begin()) return;
        try {
            const result = await restoreJournal(
                plan,
                store.getState().settings,
                !isDemoPlan && includeSettings,
                canCommit,
            );
            dispatch(journalRestored(result));
            setSuccess(
                `Import completed: ${plan.tradesToAdd.length} trades and ${plan.strategiesToAdd.length} strategies added. Existing records kept.`,
            );
            clearPreview();
        } catch (error) {
            // A new preview is required after any failed import.
            clearPreview();
            setError(message(error));
        } finally {
            end();
        }
    }

    return (
        <article className="settings-card data-management" aria-label="Data management">
            <div className="data-management__heading">
                <Database size={22} aria-hidden="true" />
                <div>
                    <h3>Data management</h3>
                    <p>Export your journal or restore a local backup.</p>
                </div>
            </div>
            {!local && (
                <p role="status">Data export and restore are available in local mode only.</p>
            )}
            <div className="data-management__grid">
                <section className="data-management__option">
                    <h4>Export trades</h4>
                    <p>CSV for spreadsheet analysis, including account and currency per trade.</p>
                    <button type="button" disabled={disabled} onClick={exportCsv}>
                        <Download size={16} aria-hidden="true" /> Export CSV
                    </button>
                </section>
                <section className="data-management__option">
                    <h4>Full backup</h4>
                    <p>
                        JSON with trades, screenshots, strategies and settings. Keep this file
                        private.
                    </p>
                    <button type="button" disabled={disabled} onClick={() => void exportJson()}>
                        <Download size={16} aria-hidden="true" /> Download JSON backup
                    </button>
                </section>
            </div>
            <section className="data-management__option">
                <h4>Restore backup</h4>
                <p>
                    Merge new records only. Existing trade IDs and strategy IDs or names are
                    skipped. Close other journal tabs before restoring.
                </p>
                <label className="data-management__file">
                    <Upload size={16} aria-hidden="true" />
                    <span>Choose JSON backup (up to 64 MB)</span>
                    <input
                        type="file"
                        accept=".json,application/json"
                        aria-label="Choose JSON backup"
                        disabled={disabled}
                        onChange={(event) => void chooseFile(event)}
                    />
                </label>
            </section>
            <section className="data-management__option">
                <h4>Demo data</h4>
                <p>
                    Explore the journal with 40 synthetic trades and 3 example strategies in account{" "}
                    {DEMO_ACCOUNT_ID} (USD). Existing records and settings are preserved. Demo
                    trades appear in history; select the demo account for separate analytics.
                </p>
                <button type="button" disabled={disabled} onClick={previewDemo}>
                    <FlaskConical size={16} aria-hidden="true" /> Preview demo data
                </button>
            </section>
            {plan && (
                <div className="data-management__preview" aria-label="Import preview">
                    <h4>Import preview</h4>
                    <p>{filename}</p>
                    <dl>
                        <div>
                            <dt>Trades to add</dt>
                            <dd>{plan.tradesToAdd.length}</dd>
                        </div>
                        <div>
                            <dt>Trades skipped</dt>
                            <dd>{plan.skippedTrades}</dd>
                        </div>
                        <div>
                            <dt>Strategies to add</dt>
                            <dd>{plan.strategiesToAdd.length}</dd>
                        </div>
                        <div>
                            <dt>Strategies skipped</dt>
                            <dd>{plan.skippedStrategies}</dd>
                        </div>
                        <div>
                            <dt>Screenshots to add</dt>
                            <dd>{plan.screenshotsToAdd}</dd>
                        </div>
                    </dl>
                    {isDemoPlan ? (
                        <p>Demo data will not change your application settings.</p>
                    ) : (
                        <label className="data-management__checkbox">
                            <input
                                type="checkbox"
                                checked={includeSettings}
                                disabled={busy}
                                onChange={(event) => setIncludeSettings(event.target.checked)}
                            />
                            Restore settings too ({plan.backup.settings.currency},{" "}
                            {plan.backup.settings.dateFormat})
                        </label>
                    )}
                    <div className="data-management__actions">
                        <button type="button" disabled={busy} onClick={clearPreview}>
                            Cancel import
                        </button>
                        <button
                            className="data-management__primary"
                            type="button"
                            disabled={disabled}
                            onClick={() => void confirmImport()}
                        >
                            Confirm import
                        </button>
                    </div>
                </div>
            )}
            {busy && <p role="status">Processing journal data...</p>}
            {error && (
                <p className="data-management__error" role="alert">
                    {error}
                </p>
            )}
            {success && (
                <p className="data-management__success" role="status">
                    {success}
                </p>
            )}
        </article>
    );
}
