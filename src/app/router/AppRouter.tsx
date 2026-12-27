import { lazy, useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";

import { MainLayout } from "../layouts/MainLayout";
import { PageContent } from "./PageContent";
import { getDocumentTitle } from "./routeTitles";

// Each route loads its JavaScript and CSS on demand. Keep the shell eager.
const DashboardPage = lazy(() =>
    import("../../pages/dashboard/DashboardPage").then((module) => ({
        default: module.DashboardPage,
    })),
);
const TradesPage = lazy(() =>
    import("../../pages/trades/TradesPage").then((module) => ({ default: module.TradesPage })),
);
const TradeCreatePage = lazy(() =>
    import("../../pages/trade-create/TradeCreatePage").then((module) => ({
        default: module.TradeCreatePage,
    })),
);
const TradeDetailsPage = lazy(() =>
    import("../../pages/trade-details/TradeDetailsPage").then((module) => ({
        default: module.TradeDetailsPage,
    })),
);
const TradeEditPage = lazy(() =>
    import("../../pages/trade-edit/TradeEditPage").then((module) => ({
        default: module.TradeEditPage,
    })),
);
const AnalyticsPage = lazy(() =>
    import("../../pages/analytics/AnalyticsPage").then((module) => ({
        default: module.AnalyticsPage,
    })),
);
const CalendarPage = lazy(() =>
    import("../../pages/calendar/CalendarPage").then((module) => ({
        default: module.CalendarPage,
    })),
);
const StrategiesPage = lazy(() =>
    import("../../pages/strategies/StrategiesPage").then((module) => ({
        default: module.StrategiesPage,
    })),
);
const SettingsPage = lazy(() =>
    import("../../pages/settings/SettingsPage").then((module) => ({
        default: module.SettingsPage,
    })),
);
const LoginPage = lazy(() =>
    import("../../pages/login/LoginPage").then((module) => ({ default: module.LoginPage })),
);
const RegisterPage = lazy(() =>
    import("../../pages/register/RegisterPage").then((module) => ({
        default: module.RegisterPage,
    })),
);

export function AppRouter() {
    const { pathname } = useLocation();

    useEffect(() => {
        document.title = getDocumentTitle(pathname);
    }, [pathname]);

    return (
        <Routes>
            <Route
                element={
                    <PageContent>
                        <Outlet />
                    </PageContent>
                }
            >
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
            </Route>

            <Route element={<MainLayout />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/trades" element={<TradesPage />} />
                <Route path="/trades/new" element={<TradeCreatePage />} />
                <Route path="/trades/:id" element={<TradeDetailsPage />} />
                <Route path="/trades/:id/edit" element={<TradeEditPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/calendar" element={<CalendarPage />} />
                <Route path="/strategies" element={<StrategiesPage />} />
                <Route path="/settings" element={<SettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
    );
}
