import { createAction } from "@reduxjs/toolkit";
import type { Strategy } from "../../../entities/strategy/model/strategySchema";
import type { Trade } from "../../../entities/trade/model/types";
import type { SettingsState } from "../../settings/model/types";

// Dispatched only after the durable import has committed successfully.
export const journalRestored = createAction<{
    trades: Trade[];
    strategies: Strategy[];
    settings: SettingsState | null;
}>("journal/restored");
