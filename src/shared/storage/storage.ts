export const storage = {
    get<T>(key: string, fallback: T): T {
        try {
            const value = localStorage.getItem(key);

            if (value === null) {
                return fallback;
            }

            return JSON.parse(value) as T;
        } catch (error) {
            console.error(`[Storage] Failed to read "${key}"`, error);

            return fallback;
        }
    },

    set<T>(key: string, value: T): boolean {
        try {
            localStorage.setItem(key, JSON.stringify(value));

            return true;
        } catch (error) {
            console.error(`[Storage] Failed to save "${key}"`, error);

            return false;
        }
    },

    remove(key: string): boolean {
        try {
            localStorage.removeItem(key);

            return true;
        } catch (error) {
            console.error(`[Storage] Failed to remove "${key}"`, error);

            return false;
        }
    },

    has(key: string): boolean {
        try {
            return localStorage.getItem(key) !== null;
        } catch {
            return false;
        }
    },
};
