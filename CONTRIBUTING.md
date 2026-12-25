# Contributing to MajikEvent

Thank you for helping improve MajikEvent.

## Before you start

- Read [README.md](README.md) for package scope and boundaries.
- Read [AGENTS.md](AGENTS.md) for repository architecture and coding guidance.
- Read [API_REFERENCE.md](API_REFERENCE.md) before changing an exported contract.
- Read [SECURITY.md](SECURITY.md) before touching key custody, trust, signatures, persistence, or redemption.

## Development environment

- Node.js 22.12.0 or newer.
- npm and an ESM-compatible TypeScript environment.
- A clean checkout of this repository.

Install the locked dependencies:

~~~bash
npm ci
~~~

## Local verification

Run the focused test or type-check while iterating. Before submitting a pull request, run:

~~~bash
npm run docs:api
npm run check
~~~

The check script runs TypeScript compilation/type checking, Vitest, package build, and package-content verification. Include the exact commands and results in your pull request description. Do not claim a check passed unless it completed successfully on the proposed changes.

The minimum supported Node.js version is 22.12.0. When a change affects runtime compatibility, verify it on that minimum version as well as your current development runtime.

## API and documentation standards

- Add JSDoc to every exported class, interface, type, enum/value contract, public method, and public factory.
- Explain what a property or parameter changes when the type alone is not clear.
- Document required fields, defaults, accepted modes, errors, and security constraints.
- Prefer concrete examples that compile against package exports.
- Do not document internal source paths as supported import paths.
- Update API_REFERENCE.md and run npm run docs:api whenever public exports change.
- Update INSTALLATION_GUIDE.md for user-visible workflow changes and README.md when package positioning or entry points change.
- Keep examples free of real credentials, private keys, recovery phrases, customer data, and reusable access links.

## Architecture boundaries

- MajikEvent may depend on MajikKey and MajikTicket; those projects must not depend on MajikEvent.
- Keep one composable event aggregate. Do not add category-specific subclasses.
- Keep event authority keys, issuer/staff/holder keys, and receipt-signer keys separate.
- Do not copy or fork ticket formats, ticket signature rules, trust records, or redemption semantics owned by MajikTicket.
- Do not silently add payment settlement, seat inventory, distributed redemption, or hosted event services to this SDK.
- Do not treat metadata, tickets, or restored event documents as an out-of-band trust root.
- Keep browser and database persistence claims out of docs unless a supported package entry and a real implementation exist.

## Pull request expectations

A good pull request should:

1. Explain the user-visible problem and the intended change.
2. Identify public API, protocol, security, and compatibility impact.
3. Add tests for behavior and regression cases.
4. Update the relevant public documentation.
5. Include verification output and any unrun checks.
6. Keep unrelated refactoring out of a focused change.

Do not add CI workflows, release tags, version bumps, or publish the package unless the issue explicitly calls for them and the release owner authorizes it.

## Security reports

Do not open a public issue containing exploit details, private-key material, or customer secrets. Use the private reporting route described in [SECURITY.md](SECURITY.md).
