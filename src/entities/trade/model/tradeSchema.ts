import { z } from "zod";

export const tradeSchema = z
    .object({
        symbol: z
            .string()
            .trim()
            .min(2, "Enter at least 2 characters")
            .max(20, "Symbol is too long")
            .transform((value) => value.toUpperCase()),

        direction: z.enum(["long", "short"]),

        entryPrice: z
            .number({
                error: "Entry price is required",
            })
            .positive("Entry price must be greater than 0"),

        exitPrice: z
            .number({
                error: "Exit price is required",
            })
            .positive("Exit price must be greater than 0"),

        positionSize: z
            .number({
                error: "Position size is required",
            })
            .positive("Position size must be greater than 0"),

        contractSize: z
            .number({
                error: "Contract size is required",
            })
            .positive("Contract size must be greater than 0"),

        stopLoss: z
            .number({
                error: "Stop loss is required",
            })
            .positive("Stop loss must be greater than 0"),

        takeProfit: z
            .number({
                error: "Take profit is required",
            })
            .positive("Take profit must be greater than 0"),

        commission: z
            .number({
                error: "Commission is required",
            })
            .min(0, "Commission cannot be negative"),

        swap: z.number({
            error: "Swap is required",
        }),

        accountBalance: z
            .number({
                error: "Account balance is required",
            })
            .min(0, "Account balance cannot be negative"),

        conversionRate: z
            .number({
                error: "Conversion rate is required",
            })
            .positive("Conversion rate must be greater than 0"),

        openedAt: z
            .string()
            .min(1, "Open date is required")
            .refine((value) => Number.isFinite(Date.parse(value)), "Invalid open date"),

        closedAt: z
            .string()
            .min(1, "Close date is required")
            .refine((value) => Number.isFinite(Date.parse(value)), "Invalid close date"),

        strategy: z.string().trim().max(100).optional(),

        setup: z.string().trim().max(100).optional(),

        session: z.enum(["asian", "london", "new-york", "other"]).optional(),

        emotion: z
            .enum(["calm", "confident", "fear", "greed", "fomo", "revenge", "neutral"])
            .optional(),

        followedPlan: z.boolean().optional(),

        notes: z.string().trim().max(2000, "Notes are too long").optional(),
    })
    .superRefine((trade, context) => {
        const openedAt = Date.parse(trade.openedAt);
        const closedAt = Date.parse(trade.closedAt);

        if (Number.isFinite(openedAt) && Number.isFinite(closedAt) && closedAt <= openedAt) {
            context.addIssue({
                code: "custom",
                path: ["closedAt"],
                message: "Close date must be later than open date",
            });
        }

        if (trade.direction === "long") {
            if (trade.stopLoss >= trade.entryPrice) {
                context.addIssue({
                    code: "custom",
                    path: ["stopLoss"],
                    message: "For a Long trade, stop loss must be below entry price",
                });
            }

            if (trade.takeProfit <= trade.entryPrice) {
                context.addIssue({
                    code: "custom",
                    path: ["takeProfit"],
                    message: "For a Long trade, take profit must be above entry price",
                });
            }
        }

        if (trade.direction === "short") {
            if (trade.stopLoss <= trade.entryPrice) {
                context.addIssue({
                    code: "custom",
                    path: ["stopLoss"],
                    message: "For a Short trade, stop loss must be above entry price",
                });
            }

            if (trade.takeProfit >= trade.entryPrice) {
                context.addIssue({
                    code: "custom",
                    path: ["takeProfit"],
                    message: "For a Short trade, take profit must be below entry price",
                });
            }
        }
    });
