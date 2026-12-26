import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

import { useAppDispatch, useAppSelector } from "../../app/store/hooks";

import { selectAllStrategies } from "../../entities/strategy/model/strategiesSlice";
import { addTrade, editTrade, fetchTrades } from "../../entities/trade/model/tradesThunks";
import {
    selectTradesError,
    selectTradesLoaded,
    selectTradesLoading,
} from "../../entities/trade/model/selectors";

import { getApiErrorMessage } from "../../shared/api";
import { TradeScreenshots } from "../../entities/trade/screenshots/ui/TradeScreenshots";

import { tradeSchema } from "../../entities/trade/model/tradeSchema";

import { TRADING_INSTRUMENTS, getInstrument } from "../../entities/trade/model/instruments";

import { TRADE_DEFAULT_VALUES } from "../../entities/trade/model/defaultValues";

import type { Trade, TradeFormValues } from "../../entities/trade/model/types";

import { getTradeFormValues, normalizeEditValues } from "./tradeFormValues";
import { TradeNumberField } from "./TradeNumberField";

import "./TradeForm.css";

interface TradeFormProps {
    trade?: Trade;
}

export function TradeForm({ trade }: TradeFormProps) {
    const dispatch = useAppDispatch();
    const navigate = useNavigate();

    const settings = useAppSelector((state) => state.settings);
    const strategies = useAppSelector(selectAllStrategies);
    const currency = trade?.accountCurrency ?? settings.currency;
    const detailsPath = trade ? `/trades/${encodeURIComponent(trade.id)}` : "/trades";
    const isLoaded = useAppSelector(selectTradesLoaded);
    const isLoading = useAppSelector(selectTradesLoading);
    const loadError = useAppSelector(selectTradesError);

    const {
        register,
        control,
        handleSubmit,
        reset,
        setValue,
        setError,
        formState: { errors, isSubmitting },
    } = useForm<TradeFormValues>({
        resolver: (values, context, options) =>
            zodResolver(tradeSchema)(
                trade ? normalizeEditValues(values, trade) : values,
                context,
                options,
            ),

        defaultValues: trade
            ? getTradeFormValues(trade)
            : { ...TRADE_DEFAULT_VALUES, accountBalance: settings.initialBalance },
    });

    const [screenshots, setScreenshots] = useState<string[]>(trade?.screenshots ?? []);
    const [isPreparingImages, setIsPreparingImages] = useState(false);
    const [screenshotsReset, setScreenshotsReset] = useState(0);
    const isBusy = isSubmitting || isLoading || isPreparingImages;

    const canSubmit = isLoaded && !isBusy;

    const submitLabel = isSubmitting
        ? "Saving..."
        : !isLoaded && !loadError
          ? "Loading..."
          : trade
            ? "Save changes"
            : "Save trade";

    async function handleSaveTrade(data: TradeFormValues) {
        if (!isLoaded || isLoading || isPreparingImages) return;

        try {
            if (trade) {
                await dispatch(
                    editTrade({
                        id: trade.id,
                        changes: {
                            ...data,
                            screenshots,
                            strategy:
                                data.strategy || (trade.strategy === undefined ? undefined : ""),
                            setup: data.setup || (trade.setup === undefined ? undefined : ""),
                            notes: data.notes || (trade.notes === undefined ? undefined : ""),
                        },
                    }),
                ).unwrap();
            } else {
                await dispatch(
                    addTrade({
                        ...data,
                        accountId: "default-account",
                        accountCurrency: currency,
                        screenshots,
                    }),
                ).unwrap();
                handleResetForm();
            }

            if (settings.notificationsEnabled) {
                toast.success(trade ? "Trade updated successfully." : "Trade saved successfully.");
            }

            navigate(detailsPath, { replace: true });
        } catch (error) {
            const message = typeof error === "string" ? error : getApiErrorMessage(error);

            setError("root.server", {
                type: "server",
                message,
            });

            if (settings.notificationsEnabled) {
                toast.error(message);
            }
        }
    }

    function handleResetForm() {
        setScreenshots(trade?.screenshots ?? []);
        setScreenshotsReset((value) => value + 1);
        reset(
            trade
                ? getTradeFormValues(trade)
                : { ...TRADE_DEFAULT_VALUES, accountBalance: settings.initialBalance },
        );
    }

    return (
        <form className="trade-form" onSubmit={handleSubmit(handleSaveTrade)} noValidate>
            <header className="trade-form__header">
                <div className="trade-form__heading">
                    <p className="trade-form__eyebrow">Trade management</p>

                    <h2>{trade ? "Edit trade" : "Add new trade"}</h2>

                    <p className="trade-form__description">
                        {trade
                            ? `Update your ${trade.symbol} trade and recalculate its performance.`
                            : "Record your trade execution, risk management and trading psychology."}
                    </p>
                </div>

                <div className="trade-form__actions">
                    <button
                        className="trade-form__button trade-form__button--secondary"
                        type="button"
                        onClick={trade ? () => navigate(detailsPath) : handleResetForm}
                        disabled={isBusy}
                    >
                        {trade ? "Cancel" : "Clear"}
                    </button>

                    <button
                        className="trade-form__button trade-form__button--primary"
                        type="submit"
                        disabled={!canSubmit}
                    >
                        {submitLabel}
                    </button>
                </div>
            </header>

            {!isLoaded && loadError && (
                <div className="trade-form__notice" role="alert">
                    <span>{loadError}</span>

                    <button
                        className="trade-form__button trade-form__button--secondary"
                        type="button"
                        disabled={isLoading}
                        onClick={() => void dispatch(fetchTrades())}
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* Trade details */}

            <section className="trade-form__section">
                <div className="trade-form__section-header">
                    <div className="trade-form__section-icon">01</div>

                    <div>
                        <h3>Trade details</h3>

                        <p>Instrument and execution details.</p>
                    </div>
                </div>

                <div className="trade-form__grid">
                    <div className="trade-form__field">
                        <label htmlFor="symbol">Instrument</label>

                        <select
                            id="symbol"
                            {...register("symbol", {
                                onChange: (event) => {
                                    const instrument = getInstrument(event.target.value);

                                    if (instrument) {
                                        setValue("contractSize", instrument.contractSize, {
                                            shouldValidate: true,
                                        });
                                    }
                                },
                            })}
                        >
                            <option value="">Select instrument</option>

                            {trade && !getInstrument(trade.symbol) && (
                                <option value={trade.symbol}>{trade.symbol}</option>
                            )}

                            {TRADING_INSTRUMENTS.map((instrument) => (
                                <option key={instrument.symbol} value={instrument.symbol}>
                                    {instrument.symbol}
                                    {" — "}
                                    {instrument.name}
                                </option>
                            ))}
                        </select>

                        {errors.symbol && (
                            <span className="trade-form__error">{errors.symbol.message}</span>
                        )}
                    </div>

                    <div className="trade-form__field">
                        <label htmlFor="direction">Direction</label>

                        <select id="direction" {...register("direction")}>
                            <option value="long">Long</option>

                            <option value="short">Short</option>
                        </select>
                    </div>

                    <TradeNumberField
                        name="entryPrice"
                        label="Entry price"
                        placeholder="2650"
                        registration={register("entryPrice", { valueAsNumber: true })}
                        error={errors.entryPrice?.message}
                    />

                    <TradeNumberField
                        name="exitPrice"
                        label="Exit price"
                        placeholder="2665"
                        registration={register("exitPrice", { valueAsNumber: true })}
                        error={errors.exitPrice?.message}
                    />

                    <TradeNumberField
                        name="positionSize"
                        label="Position size (lots)"
                        placeholder="0.1"
                        registration={register("positionSize", { valueAsNumber: true })}
                        error={errors.positionSize?.message}
                    />

                    <TradeNumberField
                        name="contractSize"
                        label="Contract size"
                        registration={register("contractSize", { valueAsNumber: true })}
                        error={errors.contractSize?.message}
                    />
                </div>
            </section>

            {/* Risk management */}

            <section className="trade-form__section">
                <div className="trade-form__section-header">
                    <div className="trade-form__section-icon">02</div>

                    <div>
                        <h3>Risk management</h3>

                        <p>Protection levels and account risk.</p>
                    </div>
                </div>

                <div className="trade-form__grid">
                    <TradeNumberField
                        name="stopLoss"
                        label="Initial stop loss"
                        placeholder="2645"
                        registration={register("stopLoss", { valueAsNumber: true })}
                        error={errors.stopLoss?.message}
                    />

                    <TradeNumberField
                        name="takeProfit"
                        label="Initial take profit"
                        placeholder="2670"
                        registration={register("takeProfit", { valueAsNumber: true })}
                        error={errors.takeProfit?.message}
                    />

                    <TradeNumberField
                        name="accountBalance"
                        label={`Balance before trade (${currency})`}
                        registration={register("accountBalance", { valueAsNumber: true })}
                        error={errors.accountBalance?.message}
                    />

                    <TradeNumberField
                        name="conversionRate"
                        label={`Quote currency to ${currency} rate`}
                        registration={register("conversionRate", { valueAsNumber: true })}
                        error={errors.conversionRate?.message}
                    />
                </div>
            </section>

            {/* Trading costs */}

            <section className="trade-form__section">
                <div className="trade-form__section-header">
                    <div className="trade-form__section-icon">03</div>

                    <div>
                        <h3>Trading costs</h3>

                        <p>Commission and overnight swap.</p>
                    </div>
                </div>

                <div className="trade-form__grid">
                    <TradeNumberField
                        name="commission"
                        label={`Commission (${currency})`}
                        registration={register("commission", { valueAsNumber: true })}
                        error={errors.commission?.message}
                    />

                    <TradeNumberField
                        name="swap"
                        label={`Swap (${currency})`}
                        registration={register("swap", { valueAsNumber: true })}
                        error={errors.swap?.message}
                    />
                </div>
            </section>

            {/* Trade context */}

            <section className="trade-form__section">
                <div className="trade-form__section-header">
                    <div className="trade-form__section-icon">04</div>

                    <div>
                        <h3>Trade context</h3>

                        <p>Strategy, setup and execution time.</p>
                    </div>
                </div>

                <div className="trade-form__grid">
                    <div className="trade-form__field">
                        <label htmlFor="strategy">Strategy</label>

                        <input
                            id="strategy"
                            placeholder="SMC"
                            list="journal-strategy-options"
                            {...register("strategy")}
                        />
                        <datalist id="journal-strategy-options">
                            {strategies.map((item) => (
                                <option key={item.id} value={item.name} />
                            ))}
                        </datalist>

                        {errors.strategy && (
                            <span className="trade-form__error">{errors.strategy.message}</span>
                        )}
                    </div>

                    <div className="trade-form__field">
                        <label htmlFor="setup">Setup</label>

                        <input id="setup" placeholder="Imbalance + FVG" {...register("setup")} />

                        {errors.setup && (
                            <span className="trade-form__error">{errors.setup.message}</span>
                        )}
                    </div>

                    <div className="trade-form__field">
                        <label htmlFor="session">Trading session</label>

                        <Controller
                            name="session"
                            control={control}
                            render={({ field }) => (
                                <select id="session" {...field} value={field.value ?? ""}>
                                    {trade && trade.session === undefined && (
                                        <option value="" disabled>
                                            Not specified
                                        </option>
                                    )}
                                    <option value="asian">Asian</option>
                                    <option value="london">London</option>
                                    <option value="new-york">New York</option>
                                    <option value="other">Other</option>
                                </select>
                            )}
                        />
                    </div>

                    <div className="trade-form__field">
                        <label htmlFor="openedAt">Opened at</label>

                        <input
                            id="openedAt"
                            type="datetime-local"
                            step="0.001"
                            {...register("openedAt")}
                        />

                        {errors.openedAt && (
                            <span className="trade-form__error">{errors.openedAt.message}</span>
                        )}
                    </div>

                    <div className="trade-form__field">
                        <label htmlFor="closedAt">Closed at</label>

                        <input
                            id="closedAt"
                            type="datetime-local"
                            step="0.001"
                            {...register("closedAt")}
                        />

                        {errors.closedAt && (
                            <span className="trade-form__error">{errors.closedAt.message}</span>
                        )}
                    </div>
                </div>
            </section>

            {/* Trading psychology */}

            <section className="trade-form__section">
                <div className="trade-form__section-header">
                    <div className="trade-form__section-icon">05</div>

                    <div>
                        <h3>Trading psychology</h3>

                        <p>Review emotions and trading discipline.</p>
                    </div>
                </div>

                <div className="trade-form__grid">
                    <div className="trade-form__field">
                        <label htmlFor="emotion">Emotional state</label>

                        <Controller
                            name="emotion"
                            control={control}
                            render={({ field }) => (
                                <select id="emotion" {...field} value={field.value ?? ""}>
                                    {trade && trade.emotion === undefined && (
                                        <option value="" disabled>
                                            Not specified
                                        </option>
                                    )}
                                    <option value="neutral">Neutral</option>
                                    <option value="calm">Calm</option>
                                    <option value="confident">Confident</option>
                                    <option value="fear">Fear</option>
                                    <option value="greed">Greed</option>
                                    <option value="fomo">FOMO</option>
                                    <option value="revenge">Revenge trading</option>
                                </select>
                            )}
                        />
                    </div>

                    <div className="trade-form__field">
                        <label htmlFor="followedPlan">Trading plan</label>

                        {trade ? (
                            <Controller
                                name="followedPlan"
                                control={control}
                                render={({ field }) => (
                                    <select
                                        id="followedPlan"
                                        {...field}
                                        value={field.value === undefined ? "" : String(field.value)}
                                        onChange={(event) =>
                                            field.onChange(event.target.value === "true")
                                        }
                                    >
                                        {trade.followedPlan === undefined && (
                                            <option value="" disabled>
                                                Not specified
                                            </option>
                                        )}
                                        <option value="true">Followed my trading plan</option>
                                        <option value="false">
                                            Did not follow my trading plan
                                        </option>
                                    </select>
                                )}
                            />
                        ) : (
                            <label className="trade-form__checkbox">
                                <input
                                    id="followedPlan"
                                    type="checkbox"
                                    {...register("followedPlan")}
                                />
                                Followed my trading plan
                            </label>
                        )}
                    </div>

                    <div className="trade-form__field trade-form__field--full">
                        <label htmlFor="notes">Notes</label>

                        <textarea
                            id="notes"
                            rows={5}
                            placeholder="Describe the setup, execution and result..."
                            {...register("notes")}
                        />

                        {errors.notes && (
                            <span className="trade-form__error">{errors.notes.message}</span>
                        )}
                    </div>
                </div>
            </section>

            <TradeScreenshots
                key={screenshotsReset}
                className="trade-form__section"
                screenshots={screenshots}
                onChange={setScreenshots}
                onBusyChange={setIsPreparingImages}
                disabled={isSubmitting || isLoading}
            />

            {errors.root?.server?.message && (
                <div className="trade-form__notice" role="alert">
                    {errors.root.server.message}
                </div>
            )}

            <footer className="trade-form__footer">
                <p>Review all trade information before saving.</p>

                <div className="trade-form__actions">
                    <button
                        className="trade-form__button trade-form__button--secondary"
                        type="button"
                        onClick={handleResetForm}
                        disabled={isBusy}
                    >
                        {trade ? "Reset changes" : "Clear form"}
                    </button>

                    <button
                        className="trade-form__button trade-form__button--primary"
                        type="submit"
                        disabled={!canSubmit}
                    >
                        {submitLabel}
                    </button>
                </div>
            </footer>
        </form>
    );
}
