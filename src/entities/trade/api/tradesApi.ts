import { z } from "zod";

import { ApiError, apiClient, apiRequest } from "../../../shared/api";
import { storage, STORAGE_KEYS } from "../../../shared/storage";

import { calculateTrade } from "../lib/calculateTrade";
import { createTrade } from "../lib/createTrade";
import { tradeSchema } from "../model/tradeSchema";

import type { CreateTradeInput, Trade, UpdateTradeInput } from "../model/types";

const inputSchema = tradeSchema.safeExtend({
    accountId: z.string().trim().min(1),
    accountCurrency: z.string().trim().min(1),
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

    screenshots: z.array(z.string()),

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
            () => {
                const trades = readTrades();

                const trade = recordSchema.parse(createTrade(validateInput(input)));

                writeTrades([...trades, trade]);

                return trade;
            },
            async () => {
                const { data } = await apiClient.post("/trades", validateInput(input));

                return recordSchema.parse(data);
            },
        );
    },

    update({ id, changes }: UpdateTradeInput): Promise<Trade> {
        return apiRequest(
            () => {
                const trades = readTrades();

                const existing = findTrade(trades, id);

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

                writeTrades(trades.map((trade) => (trade.id === id ? updated : trade)));

                return updated;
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
            () => {
                const trades = readTrades();

                findTrade(trades, id);

                writeTrades(trades.filter((trade) => trade.id !== id));

                return id;
            },
            async () => {
                await apiClient.delete(`/trades/${encodeURIComponent(id)}`);

                return id;
            },
        );
    },
};
