import { env } from "../config/env";

import { normalizeApiError } from "./apiError";

export function delay(milliseconds = env.mockDelay): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, milliseconds);
    });
}

export async function localRequest<T>(callback: () => T | Promise<T>): Promise<T> {
    await delay();

    try {
        return await callback();
    } catch (error) {
        throw normalizeApiError(error);
    }
}

export async function apiRequest<T>(
    localHandler: () => T | Promise<T>,
    remoteHandler: () => Promise<T>,
): Promise<T> {
    try {
        if (env.apiMode === "remote") {
            return await remoteHandler();
        }

        return await localRequest(localHandler);
    } catch (error) {
        throw normalizeApiError(error);
    }
}
