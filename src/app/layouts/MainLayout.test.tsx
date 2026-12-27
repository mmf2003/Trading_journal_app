// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import { MemoryRouter, Route, Routes } from "react-router-dom";

import { afterEach, describe, expect, it } from "vitest";

import { getDocumentTitle, getRouteTitle } from "../router/routeTitles";

import { MainLayout } from "./MainLayout";

function mount(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route element={<MainLayout />}>
                    <Route path="/dashboard" element={<h2>Overview</h2>} />

                    <Route path="/trades/new" element={<h2>Trade form</h2>} />

                    <Route path="/trades/:id" element={<h2>Details</h2>} />

                    <Route path="/settings" element={<h2>Preferences</h2>} />
                </Route>
            </Routes>
        </MemoryRouter>,
    );
}

afterEach(cleanup);

describe("Responsive journal shell and accessibility", () => {
    it("exposes six labeled navigation links with one active section", () => {
        mount("/dashboard");

        const nav = within(
            screen.getByRole("navigation", {
                name: "Main navigation",
            }),
        );

        expect(nav.getAllByRole("link").map((link) => link.textContent)).toEqual([
            "Dashboard",
            "Trades",
            "Analytics",
            "Calendar",
            "Strategies",
            "Settings",
        ]);

        expect(
            nav
                .getByRole("link", {
                    name: "Dashboard",
                })
                .getAttribute("aria-current"),
        ).toBe("page");

        expect(
            nav.getAllByRole("link").filter((link) => link.hasAttribute("aria-current")),
        ).toHaveLength(1);
    });

    it("keeps Trades active on nested trade routes", () => {
        mount("/trades/new");

        expect(
            screen
                .getByRole("link", {
                    name: "Trades",
                })
                .getAttribute("aria-current"),
        ).toBe("page");

        expect(
            screen.getByRole("heading", {
                level: 1,
            }).textContent,
        ).toBe("Add Trade");
    });

    it("switches the active navigation item and header after navigation", async () => {
        mount("/trades/example-id");

        expect(
            screen.getByRole("heading", {
                level: 1,
            }).textContent,
        ).toBe("Trade Details");

        fireEvent.click(
            screen.getByRole("link", {
                name: "Settings",
            }),
        );

        expect(
            await screen.findByRole("heading", {
                name: "Preferences",
            }),
        ).toBeTruthy();

        expect(
            screen.getByRole("heading", {
                level: 1,
            }).textContent,
        ).toBe("Settings");

        expect(
            screen
                .getByRole("link", {
                    name: "Settings",
                })
                .getAttribute("aria-current"),
        ).toBe("page");

        expect(
            screen
                .getByRole("link", {
                    name: "Trades",
                })
                .hasAttribute("aria-current"),
        ).toBe(false);
    });

    it("moves focus to the main landmark using the skip link", () => {
        mount("/dashboard");

        const main = screen.getByRole("main");

        const skip = screen.getByRole("link", {
            name: "Skip to main content",
        });

        expect(skip.getAttribute("href")).toBe("#main-content");

        expect(main.id).toBe("main-content");

        expect(main.tabIndex).toBe(-1);

        fireEvent.click(skip);

        expect(document.activeElement).toBe(main);
    });

    it("does not present a fake profile or authentication control", () => {
        mount("/dashboard");

        const header = within(screen.getByRole("banner"));

        expect(header.queryByRole("button")).toBeNull();

        expect(header.getByText(/^(Local|API) journal$/)).toBeTruthy();
    });
});

describe("Route titles", () => {
    it.each([
        ["/dashboard", "Dashboard"],
        ["/trades", "Trades"],
        ["/trades/new", "Add Trade"],
        ["/trades/abc", "Trade Details"],
        ["/trades/abc/edit", "Edit Trade"],
        ["/analytics", "Analytics"],
        ["/calendar", "Trading Calendar"],
        ["/strategies", "Strategies"],
        ["/settings/", "Settings"],
        ["/login", "Login"],
        ["/register", "Create account"],
    ])("resolves %s correctly", (path, title) => {
        expect(getRouteTitle(path)).toBe(title);

        expect(getDocumentTitle(path)).toBe(`${title} | Trading Journal`);
    });

    it("uses a safe title for unknown routes", () => {
        expect(getRouteTitle("/unknown")).toBe("Trading Journal");

        expect(getDocumentTitle("/unknown")).toBe("Trading Journal");
    });
});
