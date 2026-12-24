import { z } from "zod";

import { ApiError, apiClient, apiRequest } from "../../../shared/api";
import { storage, STORAGE_KEYS } from "../../../shared/storage";

import { calculateTrade } from "../lib/calculateTrade";
import { createTrade } from "../lib/createTrade";
import { tradeSchema } from "../model/tradeSchema";
import { MAX_SCREENSHOTS } from "../screenshots/screenshotFiles";
import { cleanupScreenshots, persistScreenshots } from "../screenshots/screenshotStore";

import type { CreateTradeInput, Trade, UpdateTradeInput } from "../model/types";

const inputSchema = tradeSchema.safeExtend({
    accountId: z.string().trim().min(1),
    accountCurrency: z.string().trim().min(1),
    screenshots: z.array(z.string().min(1)).max(MAX_SCREENSHOTS).optional(),
});

const nullableNumber = z.number().nullable();

const recordSchema = inputSchema.safeExtend({
    id: z.string().min(1),

    grossPnl: z.number(),
    netPnl: z.number(),

    resultPercent: nullableNumber,

    riskAmount: nullableNumber,
    riskPercent: nullableNumber,

    rewardAmount: nullableNumber,
    riskReward: nullableNumber,

    rMultiple: nullableNumber,

    durationMinutes: z.number().nonnegative(),

    result: z.enum(["win", "loss", "breakeven"]),

    screenshots: z.array(z.string().min(1)).max(MAX_SCREENSHOTS),

    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
});

const listSchema = z.array(recordSchema);

function readTrades(): Trade[] {
    const raw = localStorage.getItem(STORAGE_KEYS.TRADES);

    if (raw === null) return [];

    try {
        return listSchema.parse(JSON.parse(raw));
    } catch {
        throw new ApiError("Stored trade data is invalid.", 500, "INVALID_STORAGE");
    }
}

function writeTrades(trades: Trade[]): void {
    if (!storage.set(STORAGE_KEYS.TRADES, trades)) {
        throw new ApiError("Unable to save trades.", 500, "STORAGE_ERROR");
    }
}

function validateInput(input: CreateTradeInput): CreateTradeInput {
    const parsed = inputSchema.safeParse(input);

    if (!parsed.success) {
        throw new ApiError(
            parsed.error.issues[0]?.message ?? "Invalid trade data.",
            400,
            "VALIDATION_ERROR",
        );
    }

    return parsed.data;
}

function findTrade(trades: Trade[], id: string): Trade {
    const trade = trades.find((item) => item.id === id);

    if (!trade) {
        throw new ApiError("Trade not found.", 404, "TRADE_NOT_FOUND");
    }

    return trade;
}

export const tradesApi = {
    getAll(): Promise<Trade[]> {
        return apiRequest(readTrades, async () => {
            const { data } = await apiClient.get("/trades");

            return listSchema.parse(data);
        });
    },

    create(input: CreateTradeInput): Promise<Trade> {
        return apiRequest(
            async () => {
                const validated = validateInput(input);
                const trade = recordSchema.parse(createTrade(validated));
                const images = await persistScreenshots(trade.screenshots);

                try {
                    const saved = { ...trade, screenshots: images.references };
                    writeTrades([...readTrades(), saved]);
                    return saved;
                } catch (error) {
                    await cleanupScreenshots(images.added);
                    throw error;
                }
            },
            async () => {
                const { data } = await apiClient.post("/trades", validateInput(input));

                return recordSchema.parse(data);
            },
        );
    },

    update({ id, changes }: UpdateTradeInput): Promise<Trade> {
        return apiRequest(
            async () => {
                const existing = findTrade(readTrades(), id);

                const validated = validateInput({
                    ...existing,
                    ...changes,
                });

                const updated = recordSchema.parse({
                    ...existing,
                    ...validated,
                    ...calculateTrade(validated),

                    openedAt: new Date(validated.openedAt).toISOString(),

                    closedAt: new Date(validated.closedAt).toISOString(),

                    updatedAt: new Date().toISOString(),
                });

                const images = await persistScreenshots(updated.screenshots, existing.screenshots);
                const saved = { ...updated, screenshots: images.references };
                let next: Trade[];

                try {
                    const latest = readTrades();
                    const current = findTrade(latest, id);
                    if (JSON.stringify(current) !== JSON.stringify(existing)) {
                        throw new ApiError("Trade changed in another tab. Reload and retry.", 409);
                    }
                    next = latest.map((trade) => (trade.id === id ? saved : trade));
                    writeTrades(next);
                } catch (error) {
                    await cleanupScreenshots(images.added);
                    throw error;
                }

                await cleanupScreenshots(
                    existing.screenshots.filter(
                        (reference) => !next.some((trade) => trade.screenshots.includes(reference)),
                    ),
                );
                return saved;
            },
            async () => {
                const { data } = await apiClient.patch(
                    `/trades/${encodeURIComponent(id)}`,
                    changes,
                );

                return recordSchema.parse(data);
            },
        );
    },

    remove(id: string): Promise<string> {
        return apiRequest(
            async () => {
                const trades = readTrades();
                const removed = findTrade(trades, id);
                const next = trades.filter((trade) => trade.id !== id);
                writeTrades(next);
                await cleanupScreenshots(
                    removed.screenshots.filter(
                        (reference) => !next.some((trade) => trade.screenshots.includes(reference)),
                    ),
                );
                return id;
            },
            async () => {
                await apiClient.delete(`/trades/${encodeURIComponent(id)}`);

                return id;
            },
        );
    },
};
