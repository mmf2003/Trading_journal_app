import type { CreateTradeInput, Trade } from "../model/types";

import { tradeSchema } from "../model/tradeSchema";

import { calculateTrade } from "./calculateTrade";

export function createTrade(input: CreateTradeInput): Trade {
    const validatedData = tradeSchema.parse(input);

    const calculations = calculateTrade(validatedData);

    const now = new Date().toISOString();

    return {
        ...validatedData,
        ...calculations,

        openedAt: new Date(validatedData.openedAt).toISOString(),

        closedAt: new Date(validatedData.closedAt).toISOString(),

        id: crypto.randomUUID(),

        accountId: input.accountId,

        accountCurrency: input.accountCurrency,

        screenshots: input.screenshots ?? [],

        createdAt: now,
        updatedAt: now,
    };
}
