import { useState, type FormEvent } from "react";
import {
    strategyInputSchema,
    type Strategy,
    type StrategyInput,
} from "../../../entities/strategy/model/strategySchema";

export function StrategyEditor({
    existing,
    initialName,
    busy,
    onSave,
    onCancel,
}: {
    existing?: Strategy;
    initialName?: string;
    busy: boolean;
    onSave: (input: StrategyInput) => Promise<void>;
    onCancel: () => void;
}) {
    const [name, setName] = useState(existing?.name ?? initialName ?? "");
    const [description, setDescription] = useState(existing?.description ?? "");
    const [entryRules, setEntryRules] = useState(existing?.entryRules ?? "");
    const [exitRules, setExitRules] = useState(existing?.exitRules ?? "");
    const [checklist, setChecklist] = useState(existing?.checklist.join("\n") ?? "");
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || submitting) return;

        const result = strategyInputSchema.safeParse({
            name: existing?.name ?? name,
            description,
            entryRules,
            exitRules,
            checklist: checklist
                .split(/\r?\n/)
                .map((item) => item.trim())
                .filter(Boolean),
        });

        if (!result.success) {
            setError(result.error.issues[0]?.message ?? "Invalid strategy.");
            return;
        }

        setSubmitting(true);
        setError(null);
        try {
            await onSave(result.data);
        } catch (error) {
            setError(
                typeof error === "string"
                    ? error
                    : error instanceof Error
                      ? error.message
                      : "Unable to save strategy.",
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <form
            className="strategy-library__panel strategy-library__editor"
            aria-label={existing ? "Edit playbook" : "New playbook"}
            onSubmit={handleSubmit}
            noValidate
        >
            <h3>{existing ? "Edit playbook" : "New playbook"}</h3>
            <fieldset disabled={busy || submitting}>
                <label>
                    Strategy name
                    <input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        readOnly={Boolean(existing)}
                        maxLength={100}
                        required
                    />
                </label>
                <p className="strategy-library__hint">
                    The name links trades to this playbook and cannot be changed after creation.
                </p>
                <label>
                    Description
                    <textarea
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        maxLength={2000}
                        rows={3}
                    />
                </label>
                <div className="strategy-library__rules">
                    <label>
                        Entry rules
                        <textarea
                            value={entryRules}
                            onChange={(event) => setEntryRules(event.target.value)}
                            maxLength={3000}
                            rows={5}
                        />
                    </label>
                    <label>
                        Exit rules
                        <textarea
                            value={exitRules}
                            onChange={(event) => setExitRules(event.target.value)}
                            maxLength={3000}
                            rows={5}
                        />
                    </label>
                </div>
                <label>
                    Checklist (one item per line)
                    <textarea
                        value={checklist}
                        onChange={(event) => setChecklist(event.target.value)}
                        rows={5}
                        maxLength={4525}
                    />
                </label>
                <p className="strategy-library__hint">
                    Up to 25 unique items, 180 characters each.
                </p>
            </fieldset>

            {error && (
                <p className="strategy-library__error" role="alert">
                    {error}
                </p>
            )}
            <div className="strategy-library__actions">
                <button type="button" onClick={onCancel} disabled={busy || submitting}>
                    Cancel
                </button>
                <button
                    className="strategy-library__primary"
                    type="submit"
                    disabled={busy || submitting}
                >
                    {submitting ? "Saving..." : "Save playbook"}
                </button>
            </div>
        </form>
    );
}
