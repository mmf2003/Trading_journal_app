import type { AnalyticsScope } from "../../../entities/analytics/model/types";
import { DrawdownChart } from "./DrawdownChart";
import { EquityCurve } from "./EquityCurve";
import { PerformanceCharts } from "./PerformanceCharts";

export function DashboardCharts({ scope }: { scope: AnalyticsScope }) {
    return (
        <>
            <EquityCurve scope={scope} />
            <DrawdownChart scope={scope} />
            <PerformanceCharts scope={scope} />
        </>
    );
}
