## Summary

<!-- What changed, and why? Keep this focused on the user or engineering outcome. -->

## Change type

- [ ] Feature
- [ ] Bug fix
- [ ] Refactor / architecture
- [ ] Security
- [ ] Documentation
- [ ] Tests
- [ ] Build / tooling

## Context

<!-- Link the issue, design decision, specification, or implementation-plan task. -->
Related issue / PR:
Design or plan reference:

## Changes

<!-- Describe the important changes. Mention the key files or components when useful. -->

-

## API and compatibility

- [ ] Public API changes are intentional and documented.
- [ ] Existing public behavior and type contracts remain compatible, or breaking changes are explicitly identified.
- [ ] MajikTicket and MajikKey contracts are reused through their supported public exports; no internal dependency paths were introduced.
- [ ] Protocol formats, versions, identifiers, and canonicalization rules are unchanged unless this PR explicitly updates their specifications.
- [ ] No duplicate domain, identity, profile, validation, or wire-format contract was introduced.

**Public API / protocol impact:**

<!-- List added, changed, or removed exports and protocol effects. Write "None" when not applicable. -->

## Security and domain boundaries

- [ ] No mnemonic, recovery phrase, vault passphrase, raw private key, dangerous key JSON, access token, or other secret is logged, serialized, or exposed.
- [ ] Authority, issuer, signer, key, and event identities remain distinct and correctly bound.
- [ ] Untrusted input is validated from `unknown`; no unsafe type assertion is being used as validation.
- [ ] Event metadata remains display-only; trusted admission and lifecycle claims use the appropriate signed records/context.
- [ ] No unsupported guarantees are implied for inventory, booking, payment, quota enforcement, or redemption.

**Security considerations / boundary changes:**

<!-- Explain relevant threat-model, trust, or data-handling changes. Write "None" when not applicable. -->

## Verification

List the exact commands executed and their actual results. Do not mark a check as passed unless it was run.

| Check | Result | Notes |
| --- | --- | --- |
| Typecheck | <!-- Pass / Fail / Not run --> | <!-- Exact command or reason --> |
| Unit tests | <!-- Pass / Fail / Not run --> | <!-- Exact command, test count, or reason --> |
| Integration tests | <!-- Pass / Fail / Not run --> | <!-- Exact command or reason --> |
| Build / package tests | <!-- Pass / Fail / Not run --> | <!-- Exact command or reason --> |
| Other checks | <!-- Pass / Fail / Not run --> | <!-- Exact command or reason --> |

**Test coverage added or changed:**

<!-- Identify important cases, edge cases, and regressions covered. -->

## Documentation

- [ ] Documentation and examples were updated where behavior or public APIs changed.
- [ ] Specifications, implementation plans, and checklists remain consistent.
- [ ] No documentation describes planned functionality as already implemented.

## Reviewer checklist

- [ ] The change is scoped to the stated goal.
- [ ] The implementation follows the repository's architecture and security constraints.
- [ ] Error handling is explicit and fails safely.
- [ ] Tests cover relevant success, failure, and boundary cases.
- [ ] No unrelated CI, workflow, or configuration changes are included.
- [ ] The PR description accurately reflects what changed and what was verified.

## Additional notes

<!-- Migration steps, rollout concerns, screenshots, known limitations, or follow-up work. Write "None" when not applicable. -->
