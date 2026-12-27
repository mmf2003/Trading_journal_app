import { useRef } from "react";
import { Outlet } from "react-router-dom";

import { PageContent } from "../router/PageContent";

import { Header } from "../../widgets/header/Header";
import { Sidebar } from "../../widgets/sidebar/Sidebar";

import "./MainLayout.css";

export function MainLayout() {
    const mainRef = useRef<HTMLElement>(null);

    return (
        <div className="app-layout">
            <a
                className="app-layout__skip-link"
                href="#main-content"
                onClick={(event) => {
                    event.preventDefault();
                    mainRef.current?.focus();
                }}
            >
                Skip to main content
            </a>

            <Sidebar />

            <div className="app-layout__content">
                <Header />

                <main className="app-layout__main" id="main-content" ref={mainRef} tabIndex={-1}>
                    <PageContent>
                        <Outlet />
                    </PageContent>
                </main>
            </div>
        </div>
    );
}
