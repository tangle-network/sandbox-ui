import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
    css: false,
    // Release machines differ in speed by ten times: tests that take half a second
    // ran past the usual 5 s on a slow one and stopped a release (run 51771811386).
    testTimeout: 30_000,
    include: process.env.SANDBOX_UI_BRIDGE === "1"
      ? ["tests/integration/bridge.test.mjs"]
      : ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.mjs"],
  },
})
