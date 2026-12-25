# MajikEvent CLI

## There is no MajikEvent CLI in this release

The package does not define a package executable or a npm bin entry. Commands such as **npx majik-event**, **npx mjkevt**, or **npx @majikah/majik-event** are not supported CLI commands.

MajikEvent is a TypeScript/JavaScript SDK. Use it from your application:

~~~ts
import { createMajikEvent } from "@majikah/majik-event";

const { event } = await createMajikEvent({
  keySource: {
    kind: "generate",
    vaultPassphrase: process.env.EVENT_VAULT_PASSPHRASE!,
  },
  details: { name: "Example event" },
});
~~~

## Repository maintenance commands

These npm scripts are for contributors working in a local checkout; they are not a user-facing CLI:

~~~bash
npm ci
npm run build
npm run typecheck
npm test
npm run docs:api
npm run check
~~~

The SDK currently supports Node.js 22.12.0 or newer and ESM imports. The root entry point is **@majikah/majik-event**; the Node filesystem adapter is **@majikah/majik-event/node**; pure utility helpers are **@majikah/majik-event/utils**.

For installation and event-owner workflows, see [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md). A future command-line tool would be announced as a separate, versioned feature with its own help output and documentation.
