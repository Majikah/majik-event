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
        // Transform Ticket and its key/signature dependencies together so its
        // strict MajikKey instanceof guard sees the factory's same constructor.
        inline: [
          /@majikah\/majik-ticket/,
          /@majikah\/majik-key/,
          /@majikah\/majik-signature/,
          /@majikah\/majik-contact/,
        ],
      },
    },
  },
});
