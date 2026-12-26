import { describe, expect, it } from "vitest";
import { createTrade } from "../../trade/lib/createTrade";
import type { CreateTradeInput } from "../../trade/model/types";
import type { Strategy } from "../model/strategySchema";
import { buildStrategyReports, sortStrategyReports } from "./buildStrategyReports";

const scope = { accountId: "default-account", accountCurrency: "USD" };
const start = "2026-12-01T08:00:00.000Z";
const base: CreateTradeInput = {
    ...scope,
    symbol: "XAUUSD",
    direction: "long",
    entryPrice: 1000,
    exitPrice: 1000,
    positionSize: 1,
    contractSize: 1,
    stopLoss: 990,
    takeProfit: 1020,
    commission: 0,
    swap: 0,
    accountBalance: 10000,
    conversionRate: 1,
    openedAt: start,
    closedAt: "2026-12-01T09:00:00.000Z",
};
const trade = (pnl: number, strategy?: string, changes: Partial<CreateTradeInput> = {}) =>
    createTrade({ ...base, strategy, exitPrice: base.entryPrice + pnl, ...changes });
const playbook = (name: string): Strategy => ({
    id: name,
    name,
    description: "",
    entryRules: "",
    exitRules: "",
    checklist: [],
    createdAt: start,
    updatedAt: start,
});

describe("Strategy performance reports", () => {
    it("includes saved strategies even without any trades", () => {
        const result = buildStrategyReports([playbook("SMC")], [], scope);
        expect(result.rows[0]).toMatchObject({
            label: "SMC",
            metrics: { totalTrades: 0, winRate: null, profitFactorStatus: "unavailable" },
        });
    });

    it("links historic strategy names ignoring case and extra spaces", () => {
        const result = buildStrategyReports(
            [playbook("Price Action")],
            [trade(100, "PRICE   ACTION"), trade(-50, " price action ")],
            scope,
        );
        expect(result.rows).toHaveLength(1);
        expect(result.rows[0]).toMatchObject({
            label: "Price Action",
            metrics: { totalTrades: 2, netPnl: 50, winRate: 50, profitFactor: 2, expectancy: 25 },
        });
    });

    it("groups unregistered historical names and distinguishes unassigned trades", () => {
        const result = buildStrategyReports(
            [],
            [trade(5, "Legacy"), trade(10, "legacy"), trade(4), trade(2, " ")],
            scope,
        );
        expect(result.unassigned).toBe(2);
        expect(result.rows).toHaveLength(1);
        expect(result.rows[0]).toMatchObject({
            strategy: null,
            key: "legacy",
            metrics: { totalTrades: 2, netPnl: 15 },
        });
    });

    it("isolates account and currency and excludes other-account legacy names", () => {
        const result = buildStrategyReports(
            [playbook("A")],
            [
                trade(10, "A"),
                trade(20, "A", { accountCurrency: "EUR" }),
                trade(30, "Other", { accountId: "funded" }),
            ],
            scope,
        );
        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].metrics.netPnl).toBe(10);
    });

    it("retains linked history after deleting a playbook and reconnects when recreated", () => {
        const trades = [trade(10, "SMC")];
        expect(buildStrategyReports([], trades, scope).rows[0].strategy).toBeNull();
        expect(buildStrategyReports([playbook("SMC")], trades, scope).rows[0].metrics.netPnl).toBe(
            10,
        );
    });

    it("uses the core net metrics after fees, with breakeven in denominator", () => {
        const result = buildStrategyReports(
            [playbook("A")],
            [
                trade(10, "A", { commission: 1, swap: -1 }),
                trade(3, "A", { commission: 3 }),
                trade(-2, "A"),
            ],
            scope,
        );
        expect(result.rows[0].metrics).toMatchObject({
            totalTrades: 3,
            winningTrades: 1,
            losingTrades: 1,
            breakevenTrades: 1,
            netPnl: 6,
            winRate: 33.33,
            profitFactor: 4,
        });
    });

    it("preserves unavailable and unbounded profit factor states", () => {
        const result = buildStrategyReports(
            [playbook("Empty"), playbook("Winning")],
            [trade(10, "Winning")],
            scope,
        );
        expect(result.rows.map((row) => row.metrics.profitFactorStatus)).toEqual([
            "unavailable",
            "unbounded",
        ]);
    });

    it("sorts P&L, counts, wins and names without mutating results", () => {
        const rows = buildStrategyReports(
            [playbook("Z"), playbook("A"), playbook("B")],
            [trade(-40, "Z"), trade(10, "B"), trade(20, "B")],
            scope,
        ).rows;
        const copy = structuredClone(rows);
        expect(sortStrategyReports(rows, "name").map((row) => row.label)).toEqual(["A", "B", "Z"]);
        expect(sortStrategyReports(rows, "pnl").map((row) => row.label)).toEqual(["B", "A", "Z"]);
        expect(sortStrategyReports(rows, "count").map((row) => row.label)).toEqual(["B", "Z", "A"]);
        expect(sortStrategyReports(rows, "win-rate").map((row) => row.label)).toEqual([
            "B",
            "Z",
            "A",
        ]);
        expect(rows).toEqual(copy);
    });

    it("returns chronological linked trades without altering the input", () => {
        const records = [
            trade(20, "SMC", { closedAt: "2026-12-01T10:00:00.000Z" }),
            trade(10, "SMC"),
        ];
        const snapshot = structuredClone(records);
        expect(
            buildStrategyReports([], records, scope).rows[0].trades.map((item) => item.netPnl),
        ).toEqual([10, 20]);
        expect(records).toEqual(snapshot);
    });
});
