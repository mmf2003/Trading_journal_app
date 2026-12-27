// Cold route imports in jsdom include Vitest transforms and React Suspense.
// Wait for actual UI readiness, not an arbitrary sleep; business assertions are unchanged.
if (typeof document !== "undefined") {
    const { configure } = await import("@testing-library/react");
    configure({ asyncUtilTimeout: 5000 });
}
