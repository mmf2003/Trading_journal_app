import { matchPath } from "react-router-dom";

const routeTitles = [
    ["/dashboard", "Dashboard"],
    ["/trades", "Trades"],
    ["/trades/new", "Add Trade"],
    ["/trades/:id/edit", "Edit Trade"],
    ["/trades/:id", "Trade Details"],
    ["/analytics", "Analytics"],
    ["/calendar", "Trading Calendar"],
    ["/strategies", "Strategies"],
    ["/settings", "Settings"],
    ["/login", "Login"],
    ["/register", "Create account"],
] as const;

export function getRouteTitle(pathname: string): string {
    return routeTitles.find(([path]) => matchPath(path, pathname))?.[1] ?? "Trading Journal";
}

export function getDocumentTitle(pathname: string): string {
    const title = getRouteTitle(pathname);

    return title === "Trading Journal" ? title : `${title} | Trading Journal`;
}
