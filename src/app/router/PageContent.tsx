import { Component, Suspense, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

import "./PageContent.css";

type BoundaryProps = { children: ReactNode; errorTitle: string };
type PageContentProps = {
    children: ReactNode;
    loadingMessage?: string;
    errorTitle?: string;
};
type BoundaryState = { failed: boolean };

class PageErrorBoundary extends Component<BoundaryProps, BoundaryState> {
    state: BoundaryState = { failed: false };

    static getDerivedStateFromError(): BoundaryState {
        return { failed: true };
    }

    render() {
        if (this.state.failed) {
            return (
                <section className="page-state page-state--error" role="alert">
                    <h2>{this.props.errorTitle}</h2>
                    <p>Check your connection or reload the application to try again.</p>
                    <button type="button" onClick={() => window.location.reload()}>
                        Reload page
                    </button>
                </section>
            );
        }
        return this.props.children;
    }
}

export function PageContent({
    children,
    loadingMessage = "Loading page...",
    errorTitle = "Unable to load this page",
}: PageContentProps) {
    const { pathname } = useLocation();

    return (
        <PageErrorBoundary key={pathname} errorTitle={errorTitle}>
            <Suspense
                fallback={
                    <div className="page-state" role="status" aria-live="polite" aria-busy="true">
                        <span className="page-state__spinner" aria-hidden="true" />
                        <p>{loadingMessage}</p>
                    </div>
                }
            >
                {children}
            </Suspense>
        </PageErrorBoundary>
    );
}
