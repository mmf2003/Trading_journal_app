import { isScreenshotData } from "./screenshotFiles";

const DATABASE = "trading-journal-images";
const STORE = "screenshots";
const PREFIX = "idb:";

export function isScreenshotReference(value: string): boolean {
    return value.startsWith(PREFIX);
}

function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => {
            if (!request.result.objectStoreNames.contains(STORE)) {
                request.result.createObjectStore(STORE);
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(new Error("Unable to open image storage."));
        request.onblocked = () => {
            reject(new Error("Image storage is blocked. Close other journal tabs and retry."));
            request.onsuccess = () => request.result.close();
        };
    });
}

async function transaction<T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => () => T,
): Promise<T> {
    const database = await openDatabase();
    try {
        return await new Promise<T>((resolve, reject) => {
            const tx = database.transaction(STORE, mode);
            tx.onabort = () => reject(tx.error ?? new Error("Image storage transaction failed."));
            try {
                const result = run(tx.objectStore(STORE));
                tx.oncomplete = () => resolve(result());
            } catch (error) {
                tx.abort();
                reject(error);
            }
        });
    } finally {
        database.close();
    }
}

export const screenshotStore = {
    async save(entries: { reference: string; data: string }[]): Promise<void> {
        if (entries.length === 0) return;
        await transaction("readwrite", (store) => {
            entries.forEach(({ reference, data }) => store.add(data, reference));
            return () => undefined;
        });
    },

    async read(reference: string): Promise<string | null> {
        return transaction("readonly", (store) => {
            const request = store.get(reference);
            return () =>
                typeof request.result === "string" && isScreenshotData(request.result)
                    ? request.result
                    : null;
        });
    },

    async remove(references: string[]): Promise<void> {
        const local = references.filter(isScreenshotReference);
        if (local.length === 0) return;
        await transaction("readwrite", (store) => {
            local.forEach((reference) => store.delete(reference));
            return () => undefined;
        });
    },
};

// Existing references are allowed only if they already belong to this trade.
export async function persistScreenshots(values: string[], previous: string[] = []) {
    const entries: { reference: string; data: string }[] = [];
    const references = values.map((value) => {
        if (previous.includes(value)) return value;
        if (!isScreenshotData(value)) throw new Error("Invalid trade screenshot.");
        const reference = `${PREFIX}${crypto.randomUUID()}`;
        entries.push({ reference, data: value });
        return reference;
    });

    await screenshotStore.save(entries);
    return { references, added: entries.map(({ reference }) => reference) };
}

// Metadata is already committed (or rolled back). Cleanup errors must not turn
// a successful trade save into a failed one.
export async function cleanupScreenshots(references: string[]): Promise<void> {
    if (!references.some(isScreenshotReference)) return;
    try {
        await screenshotStore.remove(references);
    } catch {
        console.warn("Unable to remove unused trade images from IndexedDB.");
    }
}
