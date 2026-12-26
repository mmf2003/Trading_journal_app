import {
    Settings,
    Wallet,
    CalendarDays,
    Bell,
    LayoutGrid,
    RotateCcw,
    CheckCircle2,
} from "lucide-react";

import { useAppDispatch, useAppSelector } from "../../app/store/hooks";

import {
    selectSettings,
    setCurrency,
    setDateFormat,
    setInitialBalance,
    setNotificationsEnabled,
    setCompactMode,
    resetSettings,
} from "../../features/settings";

import type { Currency, DateFormat } from "../../features/settings";

import { DataManagementPanel } from "../../features/data-management/components/DataManagementPanel";

import "./SettingsPage.css";

export function SettingsPage() {
    const dispatch = useAppDispatch();

    const settings = useAppSelector(selectSettings);

    return (
        <section className="settings-page">
            <div className="settings-page__heading">
                <div>
                    <h2>Application Settings</h2>

                    <p>Customize your trading journal experience.</p>
                </div>

                <button
                    type="button"
                    className="settings-reset"
                    onClick={() => dispatch(resetSettings())}
                >
                    <RotateCcw size={16} />
                    Reset defaults
                </button>
            </div>

            <div className="settings-status">
                <CheckCircle2 size={18} />

                <div>
                    <strong>Redux Store Connected</strong>

                    <p>Settings are synchronized with the application state.</p>
                </div>
            </div>

            <div className="settings-grid">
                <article className="settings-card">
                    <div className="settings-card__heading">
                        <Wallet size={22} />

                        <div>
                            <h3>Trading Preferences</h3>

                            <p>Configure your trading environment.</p>
                        </div>
                    </div>

                    <div className="settings-field">
                        <label htmlFor="currency">Account currency</label>

                        <select
                            id="currency"
                            value={settings.currency}
                            onChange={(event) =>
                                dispatch(setCurrency(event.target.value as Currency))
                            }
                        >
                            <option value="USD">USD — US Dollar</option>

                            <option value="EUR">EUR — Euro</option>

                            <option value="GBP">GBP — British Pound</option>

                            <option value="USDT">USDT — Tether</option>
                        </select>
                    </div>

                    <div className="settings-field">
                        <label htmlFor="initialBalance">Initial balance</label>

                        <input
                            id="initialBalance"
                            type="number"
                            min={0}
                            step={100}
                            value={settings.initialBalance}
                            onChange={(event) => {
                                const value = event.target.valueAsNumber;

                                if (Number.isFinite(value)) {
                                    dispatch(setInitialBalance(value));
                                }
                            }}
                        />
                    </div>
                </article>

                <article className="settings-card">
                    <div className="settings-card__heading">
                        <CalendarDays size={22} />

                        <div>
                            <h3>Regional Settings</h3>

                            <p>Configure date display preferences.</p>
                        </div>
                    </div>

                    <div className="settings-field">
                        <label htmlFor="dateFormat">Date format</label>

                        <select
                            id="dateFormat"
                            value={settings.dateFormat}
                            onChange={(event) =>
                                dispatch(setDateFormat(event.target.value as DateFormat))
                            }
                        >
                            <option value="DD/MM/YYYY">DD/MM/YYYY</option>

                            <option value="MM/DD/YYYY">MM/DD/YYYY</option>

                            <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                        </select>
                    </div>
                </article>

                <article className="settings-card">
                    <div className="settings-card__heading">
                        <Bell size={22} />

                        <div>
                            <h3>Notifications</h3>

                            <p>Manage notification preferences.</p>
                        </div>
                    </div>

                    <div className="settings-toggle-row">
                        <div>
                            <strong>Enable notifications</strong>

                            <p>Show application notifications.</p>
                        </div>

                        <button
                            type="button"
                            role="switch"
                            aria-label="Enable notifications"
                            aria-checked={settings.notificationsEnabled}
                            className={`settings-switch ${
                                settings.notificationsEnabled ? "settings-switch--active" : ""
                            }`}
                            onClick={() =>
                                dispatch(setNotificationsEnabled(!settings.notificationsEnabled))
                            }
                        >
                            <span />
                        </button>
                    </div>
                </article>

                <article className="settings-card">
                    <div className="settings-card__heading">
                        <LayoutGrid size={22} />

                        <div>
                            <h3>Interface Preferences</h3>

                            <p>Customize application layout.</p>
                        </div>
                    </div>

                    <div className="settings-toggle-row">
                        <div>
                            <strong>Compact mode</strong>

                            <p>Prefer more compact data tables.</p>
                        </div>

                        <button
                            type="button"
                            role="switch"
                            aria-label="Compact mode"
                            aria-checked={settings.compactMode}
                            className={`settings-switch ${
                                settings.compactMode ? "settings-switch--active" : ""
                            }`}
                            onClick={() => dispatch(setCompactMode(!settings.compactMode))}
                        >
                            <span />
                        </button>
                    </div>
                </article>
            </div>

            <article className="settings-card settings-preview">
                <div className="settings-card__heading">
                    <Settings size={22} />

                    <div>
                        <h3>Current Configuration</h3>

                        <p>Live preview of Redux application state.</p>
                    </div>
                </div>

                <div className="settings-preview__grid">
                    <div>
                        <span>Currency</span>
                        <strong>{settings.currency}</strong>
                    </div>

                    <div>
                        <span>Initial Balance</span>

                        <strong>
                            {settings.initialBalance.toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                            })}{" "}
                            {settings.currency}
                        </strong>
                    </div>

                    <div>
                        <span>Date Format</span>
                        <strong>{settings.dateFormat}</strong>
                    </div>

                    <div>
                        <span>Notifications</span>

                        <strong>{settings.notificationsEnabled ? "Enabled" : "Disabled"}</strong>
                    </div>

                    <div>
                        <span>Compact Mode</span>

                        <strong>{settings.compactMode ? "Enabled" : "Disabled"}</strong>
                    </div>
                </div>
            </article>

            <DataManagementPanel />
        </section>
    );
}
