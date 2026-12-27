import { calculateTrade } from "../../../entities/trade/lib/calculateTrade";
import { tradeSchema } from "../../../entities/trade/model/tradeSchema";
import type { Trade, TradeFormValues } from "../../../entities/trade/model/types";
import type { Strategy } from "../../../entities/strategy/model/strategySchema";
import type { SettingsState } from "../../settings/model/types";
import {
    BACKUP_FORMAT,
    BACKUP_VERSION,
    validateBackup,
    type JournalBackup,
} from "../model/backupSchema";

export const DEMO_ACCOUNT_ID = "demo-account-v1";
export const DEMO_TRADE_COUNT = 40;
export const DEMO_STRATEGY_COUNT = 3;

const instruments = [
    { symbol: "XAUUSD", price: 2650, distance: 5, contractSize: 100, positionSize: 0.2 },
    { symbol: "EURUSD", price: 1.085, distance: 0.002, contractSize: 100000, positionSize: 0.5 },
    { symbol: "BTCUSD", price: 64000, distance: 500, contractSize: 1, positionSize: 0.2 },
    { symbol: "GER40", price: 18500, distance: 50, contractSize: 1, positionSize: 2 },
] as const;

const strategyNames = ["Demo - Breakout", "Demo - Mean Reversion", "Demo - Trend Follow"] as const;
const sessions = ["asian", "london", "new-york"] as const;
const emotions = ["calm", "confident", "neutral", "fear", "fomo"] as const;
const outcomes = [1.8, -1, 1.3, 0, -0.8, 2.1, -1, 1.5, -0.5, 0.8] as const;

function localDate(anchor: Date, daysAgo: number, hour: number): Date {
    const result = new Date(anchor);
    result.setDate(result.getDate() - daysAgo);
    result.setHours(hour, 0, 0, 0);
    return result;
}

/** Synthetic, versioned examples. Stable IDs make the normal merge operation repeatable. */
export function createDemoBackup(settings: SettingsState, now = new Date()): JournalBackup {
    if (!Number.isFinite(now.getTime())) throw new Error("Invalid demo date.");
    const createdAt = localDate(now, 61, 8).toISOString();
    const strategies: Strategy[] = strategyNames.map((name, index) => ({
        id: `demo-v1-strategy-${index + 1}`,
        name,
        description:
            "Synthetic example for exploring journal features, not a trading recommendation.",
        entryRules: "Record the example setup and risk fields.",
        exitRules: "Record the example exit and review the outcome.",
        checklist: ["Record setup", "Record risk", "Review outcome"],
        createdAt,
        updatedAt: createdAt,
    }));

    let balance = 10000;
    const trades: Trade[] = Array.from({ length: DEMO_TRADE_COUNT }, (_, index) => {
        const instrument = instruments[index % instruments.length];
        const direction = Math.floor(index / 3) % 2 === 0 ? "long" : "short";
        const sign = direction === "long" ? 1 : -1;
        const strategy = strategyNames[index % strategyNames.length];
        const session = sessions[Math.floor(index / 2) % sessions.length];
        const outcome = outcomes[index % outcomes.length];
        const openedAt = localDate(
            now,
            60 - Math.floor((index * 59) / (DEMO_TRADE_COUNT - 1)),
            8 + (index % 5) * 2,
        );
        const closedAt = new Date(openedAt.getTime() + (25 + (index % 7) * 20) * 60000);
        const entryPrice = instrument.price + (instrument.distance * ((index % 9) - 4)) / 2;
        const commission = outcome === 0 ? 0 : 4 + (index % 3);
        const swap = outcome !== 0 && index % 11 === 0 ? -2 : 0;

        const values: TradeFormValues = tradeSchema.parse({
            symbol: instrument.symbol,
            direction,
            entryPrice,
            exitPrice: entryPrice + sign * instrument.distance * outcome,
            positionSize: instrument.positionSize,
            contractSize: instrument.contractSize,
            stopLoss: entryPrice - sign * instrument.distance,
            takeProfit: entryPrice + sign * instrument.distance * 2.5,
            commission,
            swap,
            accountBalance: balance,
            conversionRate: 1,
            openedAt: openedAt.toISOString(),
            closedAt: closedAt.toISOString(),
            strategy,
            setup: ["Range test", "Pullback example", "Momentum example"][index % 3],
            session,
            emotion: emotions[index % emotions.length],
            followedPlan: index % 4 !== 0,
            notes: "Synthetic demonstration trade; not a real execution or historical market price.",
        });
        const metrics = calculateTrade(values);
        const timestamp = values.closedAt;
        balance = Number((balance + metrics.netPnl).toFixed(2));
        return {
            ...values,
            ...metrics,
            id: `demo-v1-trade-${String(index + 1).padStart(3, "0")}`,
            accountId: DEMO_ACCOUNT_ID,
            accountCurrency: "USD",
            screenshots: [],
            createdAt: timestamp,
            updatedAt: timestamp,
        };
    });

    return validateBackup({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: now.toISOString(),
        trades,
        strategies,
        settings,
    });
}
