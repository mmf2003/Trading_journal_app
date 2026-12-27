import { Database } from "lucide-react";
import { useLocation } from "react-router-dom";

import { getRouteTitle } from "../../app/router/routeTitles";
import { env } from "../../shared/config/env";

import "./Header.css";

export function Header() {
    const { pathname } = useLocation();

    return (
        <header className="header">
            <h1 className="header__title">{getRouteTitle(pathname)}</h1>

            <div className="header__workspace">
                <Database size={16} aria-hidden="true" />

                <span>{env.apiMode === "local" ? "Local journal" : "API journal"}</span>
            </div>
        </header>
    );
}
