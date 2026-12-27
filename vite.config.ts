import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
    plugins: [react()],

    build: {
        manifest: true,
    },

    test: {
        setupFiles: ["./src/test/setup.ts"],

        testTimeout: 10000,

        maxWorkers: 2,

        coverage: {
            provider: "v8",

            include: ["src/**/*.{ts,tsx}", "scripts/analyze-bundle.mjs"],

            exclude: ["**/*.test.*", "**/*.spec.*", "**/__tests__/**", "**/*.d.ts", "src/test/**"],
        },
    },
});
