import type { TradeFormValues } from "./types";

export const TRADE_DEFAULT_VALUES: Partial<TradeFormValues> = {
    symbol: "",

    direction: "long",

    contractSize: 1,

    commission: 0,
    swap: 0,

    accountBalance: 10000,
    conversionRate: 1,

    strategy: "",
    setup: "",

    session: "other",
    emotion: "neutral",

    followedPlan: true,

    notes: "",
};
