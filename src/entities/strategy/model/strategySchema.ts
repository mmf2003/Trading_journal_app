import { z } from "zod";

export const strategyNameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

export const strategyFieldsSchema = z.object({
    description: z.string().trim().max(2000),
    entryRules: z.string().trim().max(3000),
    exitRules: z.string().trim().max(3000),
    checklist: z
        .array(z.string().trim().min(1).max(180))
        .max(25)
        .refine((items) => new Set(items.map(strategyNameKey)).size === items.length, {
            message: "Checklist items must be unique.",
        }),
});

export const strategyInputSchema = strategyFieldsSchema.extend({
    name: z
        .string()
        .trim()
        .min(1, "Strategy name is required.")
        .max(100)
        .transform((value) => value.replace(/\s+/g, " ")),
});

export const strategyRecordSchema = strategyInputSchema.extend({
    id: z.string().min(1),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
});

export const strategyListSchema = z
    .array(strategyRecordSchema)
    .refine(
        (items) =>
            new Set(items.map((item) => item.id)).size === items.length &&
            new Set(items.map((item) => strategyNameKey(item.name))).size === items.length,
        { message: "Duplicate strategy names or IDs." },
    );

export type StrategyInput = z.infer<typeof strategyInputSchema>;
export type StrategyFields = z.infer<typeof strategyFieldsSchema>;
export type Strategy = z.infer<typeof strategyRecordSchema>;
export type UpdateStrategyInput = { id: string; changes: StrategyFields };
