import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Native components are tested through react-native-web in jsdom.
    alias: { "react-native": "react-native-web" },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
});
