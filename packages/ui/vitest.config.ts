import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Web components render in jsdom; token tests are plain Node and work there too.
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
});
