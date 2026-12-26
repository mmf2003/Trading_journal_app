import { ApiError, apiClient, apiRequest } from "../../../shared/api";
import { storage, STORAGE_KEYS } from "../../../shared/storage";

import { calculateTrade } from "../lib/calculateTrade";
import { createTrade } from "../lib/createTrade";
import { tradeInputSchema, tradeRecordSchema, tradeListSchema } from "../model/tradeRecordSchema";
import { cleanupScreenshots, persistScreenshots } from "../screenshots/screenshotStore";

import type { CreateTradeInput, Trade, UpdateTradeInput } from "../model/types";

function readTrades(): Trade[] {
    const raw = localStorage.getItem(STORAGE_KEYS.TRADES);

    if (raw === null) return [];

    try {
        return tradeListSchema.parse(JSON.parse(raw));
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
    const parsed = tradeInputSchema.safeParse(input);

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

            return tradeListSchema.parse(data);
        });
    },

    create(input: CreateTradeInput): Promise<Trade> {
        return apiRequest(
            async () => {
                const validated = validateInput(input);
                const trade = tradeRecordSchema.parse(createTrade(validated));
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

                return tradeRecordSchema.parse(data);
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

                const updated = tradeRecordSchema.parse({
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

                return tradeRecordSchema.parse(data);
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
