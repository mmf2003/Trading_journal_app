// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { lazy, type ComponentType } from "react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MainLayout } from "../layouts/MainLayout";
import { PageContent } from "./PageContent";

function deferredPage() {
    let resolve!: (module: { default: ComponentType }) => void;
    let reject!: (reason: Error) => void;
    const promise = new Promise<{ default: ComponentType }>((ok, fail) => {
        resolve = ok;
        reject = fail;
    });
    return { Page: lazy(() => promise), resolve, reject };
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("Lazy route loading and error recovery", () => {
    it("keeps the sidebar and header usable while a page chunk loads", async () => {
        const { Page, resolve } = deferredPage();
        render(
            <MemoryRouter initialEntries={["/trades"]}>
                <Routes>
                    <Route element={<MainLayout />}>
                        <Route path="/trades" element={<Page />} />
                    </Route>
                </Routes>
            </MemoryRouter>,
        );
        expect(screen.getByRole("navigation")).toBeTruthy();
        expect(screen.getByRole("heading", { name: "Trades" })).toBeTruthy();
        expect(screen.getByRole("status").textContent).toBe("Loading page...");
        expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
        await act(async () => resolve({ default: () => <h2>History is ready</h2> }));
        expect(await screen.findByRole("heading", { name: "History is ready" })).toBeTruthy();
        expect(screen.queryByRole("status")).toBeNull();
    });

    it("shows recovery on failed lazy imports and resets the boundary on navigation", async () => {
        const { Page, reject } = deferredPage();
        const error = new Error("Chunk download failed");
        vi.spyOn(console, "error").mockImplementation(() => {});
        render(
            <MemoryRouter initialEntries={["/trades"]}>
                <Link to="/settings">Open settings</Link>
                <Routes>
                    <Route element={<MainLayout />}>
                        <Route path="/trades" element={<Page />} />
                        <Route path="/settings" element={<h2>Settings available</h2>} />
                    </Route>
                </Routes>
            </MemoryRouter>,
        );
        await act(async () => reject(error));
        expect((await screen.findByRole("alert")).textContent).toContain(
            "Unable to load this page",
        );
        expect(screen.getByRole("button", { name: "Reload page" })).toBeTruthy();
        expect(screen.getByRole("navigation")).toBeTruthy();
        fireEvent.click(screen.getByRole("link", { name: "Open settings" }));
        expect(await screen.findByText("Settings available")).toBeTruthy();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("isolates a chart chunk error without removing the surrounding dashboard metrics", async () => {
        const { Page, reject } = deferredPage();
        vi.spyOn(console, "error").mockImplementation(() => {});
        render(
            <MemoryRouter>
                <h2>Net P&L</h2>
                <PageContent
                    loadingMessage="Loading performance charts..."
                    errorTitle="Unable to load performance charts"
                >
                    <Page />
                </PageContent>
            </MemoryRouter>,
        );
        expect(screen.getByRole("status").textContent).toBe("Loading performance charts...");
        expect(screen.getByRole("heading", { name: "Net P&L" })).toBeTruthy();
        await act(async () => reject(new Error("Offline")));
        expect((await screen.findByRole("alert")).textContent).toContain(
            "Unable to load performance charts",
        );
        expect(screen.getByRole("heading", { name: "Net P&L" })).toBeTruthy();
    });
});
