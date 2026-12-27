import {
    BarChart3,
    CalendarDays,
    ClipboardList,
    LayoutDashboard,
    Settings,
    Target,
} from "lucide-react";

import { NavLink } from "react-router-dom";

import "./Sidebar.css";

const navigationItems = [
    {
        label: "Dashboard",
        path: "/dashboard",
        Icon: LayoutDashboard,
    },
    {
        label: "Trades",
        path: "/trades",
        Icon: ClipboardList,
    },
    {
        label: "Analytics",
        path: "/analytics",
        Icon: BarChart3,
    },
    {
        label: "Calendar",
        path: "/calendar",
        Icon: CalendarDays,
    },
    {
        label: "Strategies",
        path: "/strategies",
        Icon: Target,
    },
    {
        label: "Settings",
        path: "/settings",
        Icon: Settings,
    },
];

export function Sidebar() {
    return (
        <aside className="sidebar">
            <div className="sidebar__logo">
                <img
                    className="sidebar__logo-mark"
                    src={`${import.meta.env.BASE_URL}favicon.svg`}
                    alt=""
                    width={40}
                    height={40}
                />

                <strong>Trading Journal</strong>
            </div>

            <nav className="sidebar__navigation" aria-label="Main navigation">
                {navigationItems.map(({ label, path, Icon }) => (
                    <NavLink
                        key={path}
                        to={path}
                        end={path !== "/trades"}
                        className={({ isActive }) =>
                            isActive ? "sidebar__link sidebar__link--active" : "sidebar__link"
                        }
                    >
                        <Icon size={19} aria-hidden="true" strokeWidth={1.8} />

                        <span>{label}</span>
                    </NavLink>
                ))}
            </nav>
        </aside>
    );
}
