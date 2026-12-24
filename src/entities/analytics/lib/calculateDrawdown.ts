import type { EquityCurve, EquityPoint } from "./calculateEquityCurve";

export type DrawdownPoint = EquityPoint & {
    peakEquity: number;
    drawdownAmount: number;
    drawdownPercent: number | null;
};

export type DrawdownAnalytics = {
    peakEquity: number | null;
    currentDrawdown: number | null;
    currentDrawdownPercent: number | null;
    maxDrawdown: number | null;
    maxDrawdownPercent: number | null;
    recoveryFactor: number | null;
    points: DrawdownPoint[];
};

function round(value: number): number {
    const rounded = Number(value.toFixed(2));
    return rounded === 0 ? 0 : rounded;
}

export function calculateDrawdown(curve: EquityCurve): DrawdownAnalytics {
    if (curve.startingBalance === null || curve.points.length === 0) {
        return {
            peakEquity: null,
            currentDrawdown: null,
            currentDrawdownPercent: null,
            maxDrawdown: null,
            maxDrawdownPercent: null,
            recoveryFactor: null,
            points: [],
        };
    }

    let peakEquity = curve.startingBalance;
    let maxDrawdown = 0;
    let maxDrawdownPercent: number | null = null;

    const points = curve.points.map((point): DrawdownPoint => {
        peakEquity = Math.max(peakEquity, point.equity);

        const drawdownAmount = round(peakEquity - point.equity);

        // A percentage is undefined until there is a positive high-water mark.
        const percent = peakEquity > 0 ? (drawdownAmount / peakEquity) * 100 : null;

        maxDrawdown = Math.max(maxDrawdown, drawdownAmount);

        if (percent !== null) {
            maxDrawdownPercent = Math.max(maxDrawdownPercent ?? 0, percent);
        }

        return {
            ...point,
            peakEquity,
            drawdownAmount,
            drawdownPercent: percent === null ? null : round(percent),
        };
    });

    const lastPoint = points[points.length - 1];

    return {
        peakEquity,
        currentDrawdown: lastPoint.drawdownAmount,
        currentDrawdownPercent: lastPoint.drawdownPercent,
        maxDrawdown,
        maxDrawdownPercent: maxDrawdownPercent === null ? null : round(maxDrawdownPercent),
        recoveryFactor: maxDrawdown > 0 ? round(curve.cumulativePnl / maxDrawdown) : null,
        points,
    };
}
