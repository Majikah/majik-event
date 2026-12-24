# Changelog

All notable changes to MajikEvent are documented here. This project follows semantic versioning once a public release is published.

## Unreleased

### Added

- Deliberate ESM package-root API through `@majikah/majik-event`.
- Stable `src/majik-event.ts` domain facade and root declaration entry point.
- Explicit Node filesystem adapter entry point through `@majikah/majik-event/node`.
- Generated public-export inventory and TypeScript API reference.
- Security policy covering event key custody, dangerous import, trust provisioning, ticket boundaries, and filesystem persistence.
- Package verification command that imports both built entry points and inspects npm pack contents.

### Changed

- Package metadata now declares `exports`, `types`, `main`, package files, and supported Node runtime.
- `npm run check` includes build-artifact and package-content verification through `npm run test:package`.
- Public API tests import through the root source entry point instead of deep aggregate implementation paths.

### Security

- Node filesystem storage is no longer part of the package root import graph; it is an explicit Node-only subpath.
- Internal aggregate reconstruction helpers and validators are not re-exported from the root API.

### Not included

- No CommonJS build or browser-specific adapter is claimed.
- No database adapter is introduced without a consumer-defined transaction/durability contract.
- Full MajikTicket issuance-coordinator, verification, and redemption compatibility remains a separately tracked Phase 6 gate.
- No payment settlement, atomic seat inventory, or quota-consumption service is added.
