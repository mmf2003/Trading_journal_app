export type ApiMode = "local" | "remote";

function parsePositiveNumber(value: string | undefined, fallback: number): number {
    const parsed = Number(value);

    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const env = {
    appName: import.meta.env.VITE_APP_NAME || "Trading Journal",

    appVersion: import.meta.env.VITE_APP_VERSION || "0.1.0",

    apiMode: (import.meta.env.VITE_API_MODE === "remote" ? "remote" : "local") as ApiMode,

    apiUrl: import.meta.env.VITE_API_URL || "http://localhost:3000/api",

    apiTimeout: parsePositiveNumber(import.meta.env.VITE_API_TIMEOUT, 10000),

    mockDelay: parsePositiveNumber(import.meta.env.VITE_MOCK_DELAY, 300),

    isDevelopment: import.meta.env.DEV,

    isProduction: import.meta.env.PROD,
};
