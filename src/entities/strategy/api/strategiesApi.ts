import { ApiError, apiClient, apiRequest } from "../../../shared/api";
import { storage, STORAGE_KEYS } from "../../../shared/storage";
import {
    strategyNameKey,
    strategyInputSchema,
    strategyFieldsSchema,
    strategyRecordSchema,
    strategyListSchema,
    type Strategy,
    type StrategyInput,
    type UpdateStrategyInput,
} from "../model/strategySchema";

function readStrategies(): Strategy[] {
    const raw = localStorage.getItem(STORAGE_KEYS.STRATEGIES);
    if (raw === null) return [];
    try {
        return strategyListSchema.parse(JSON.parse(raw));
    } catch {
        throw new ApiError("Stored strategy data is invalid.", 500, "INVALID_STORAGE");
    }
}

function writeStrategies(items: Strategy[]): void {
    if (!storage.set(STORAGE_KEYS.STRATEGIES, items)) {
        throw new ApiError("Unable to save strategies.", 500, "STORAGE_ERROR");
    }
}

function validateInput(input: StrategyInput): StrategyInput {
    const result = strategyInputSchema.safeParse(input);
    if (!result.success)
        throw new ApiError(
            result.error.issues[0]?.message ?? "Invalid strategy.",
            400,
            "VALIDATION_ERROR",
        );
    return result.data;
}

function validateChanges(input: UpdateStrategyInput["changes"]): UpdateStrategyInput["changes"] {
    const result = strategyFieldsSchema.strict().safeParse(input);
    if (!result.success)
        throw new ApiError(
            result.error.issues[0]?.message ?? "Invalid strategy.",
            400,
            "VALIDATION_ERROR",
        );
    return result.data;
}

function findStrategy(items: Strategy[], id: string): Strategy {
    const item = items.find((strategy) => strategy.id === id);
    if (!item) throw new ApiError("Strategy not found.", 404, "STRATEGY_NOT_FOUND");
    return item;
}

export const strategiesApi = {
    getAll(): Promise<Strategy[]> {
        return apiRequest(readStrategies, async () => {
            const { data } = await apiClient.get("/strategies");
            return strategyListSchema.parse(data);
        });
    },
    create(input: StrategyInput): Promise<Strategy> {
        return apiRequest(
            () => {
                const validated = validateInput(input);
                const items = readStrategies();
                if (
                    items.some(
                        (item) => strategyNameKey(item.name) === strategyNameKey(validated.name),
                    )
                ) {
                    throw new ApiError(
                        "A strategy with this name already exists.",
                        409,
                        "DUPLICATE_NAME",
                    );
                }
                const now = new Date().toISOString();
                const created = strategyRecordSchema.parse({
                    ...validated,
                    id: crypto.randomUUID(),
                    createdAt: now,
                    updatedAt: now,
                });
                writeStrategies([...items, created]);
                return created;
            },
            async () => {
                const { data } = await apiClient.post("/strategies", validateInput(input));
                return strategyRecordSchema.parse(data);
            },
        );
    },
    update({ id, changes }: UpdateStrategyInput): Promise<Strategy> {
        return apiRequest(
            () => {
                const items = readStrategies();
                const existing = findStrategy(items, id);
                const updated = strategyRecordSchema.parse({
                    ...existing,
                    ...validateChanges(changes),
                    updatedAt: new Date().toISOString(),
                });
                writeStrategies(items.map((item) => (item.id === id ? updated : item)));
                return updated;
            },
            async () => {
                const { data } = await apiClient.patch(
                    `/strategies/${encodeURIComponent(id)}`,
                    validateChanges(changes),
                );
                const updated = strategyRecordSchema.parse(data);
                if (updated.id !== id) throw new ApiError("Unexpected strategy ID.");
                return updated;
            },
        );
    },
    remove(id: string): Promise<string> {
        return apiRequest(
            () => {
                const items = readStrategies();
                findStrategy(items, id);
                // Do not touch trades or their historic strategy labels.
                writeStrategies(items.filter((item) => item.id !== id));
                return id;
            },
            async () => {
                await apiClient.delete(`/strategies/${encodeURIComponent(id)}`);
                return id;
            },
        );
    },
};
