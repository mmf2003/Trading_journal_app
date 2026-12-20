const PREFIX = "trading-journal";

export const STORAGE_KEYS = {
    SETTINGS: `${PREFIX}:settings:v1`,
    TRADES: `${PREFIX}:trades:v1`,
    STRATEGIES: `${PREFIX}:strategies:v1`,
    ACCOUNTS: `${PREFIX}:accounts:v1`,
    SESSION: `${PREFIX}:session:v1`,
    USERS: `${PREFIX}:users:v1`,
} as const;
