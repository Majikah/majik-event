import { defineConfig } from "vitest/config";

export default defineConfig({
  // The factory and MajikTicket's signer adapter must resolve one runtime
  // MajikKey constructor; duplicate ESM module instances break instanceof.
  resolve: {
    dedupe: ["@majikah/majik-key"],
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    globals: true,
    pool: "threads",
    hookTimeout: 60000,
    testTimeout: 60000,
    server: {
      deps: {
        // This tells Vitest to fix the missing extensions for this specific library on the fly
        inline: [/@majikah\/majik-key/, /@majikah\/majik-contact/],
      },
    },
  },
});
