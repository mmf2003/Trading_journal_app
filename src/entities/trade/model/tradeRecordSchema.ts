import { z } from "zod";

import { tradeSchema } from "./tradeSchema";
import { MAX_SCREENSHOTS } from "../screenshots/screenshotFiles";

export const tradeInputSchema = tradeSchema.safeExtend({
    accountId: z.string().trim().min(1),
    accountCurrency: z.string().trim().min(1),
    screenshots: z.array(z.string().min(1)).max(MAX_SCREENSHOTS).optional(),
});

const nullableNumber = z.number().nullable();

export const tradeRecordSchema = tradeInputSchema.safeExtend({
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

export const tradeListSchema = z.array(tradeRecordSchema);
