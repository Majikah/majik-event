# Security Policy

## Supported security boundary

MajikEvent is an event-domain SDK with an event-owned MajikKey authority. It is not a hosted key-management service, payment processor, ticket marketplace, seat inventory, or admission-control system. Security decisions outside the implemented domain and signing boundaries remain the responsibility of the integrating application.

Supported runtime: Node.js `>=22.12.0`. The package is ESM. The filesystem repository is exposed only through `@majikah/majik-event/node`.

## Key custody and recovery

- Each event authority owns one dedicated MajikKey account. Do not reuse the same key fingerprint for unrelated events or an issuer role.
- The `generate` key source returns its recovery phrase once in the creation result. The aggregate does not retain it. Applications must present and securely back up the phrase through a separate recovery flow.
- The `mnemonic` path imports caller-supplied secret material. MajikEvent checks the supported word count before derivation; the MajikKey creation path then verifies the BIP-39 checksum. Do not log, serialize, transmit to analytics, or store the phrase in ordinary event metadata.
- `mnemonicLanguage` is checked against the MajikKey 1.4.0 language allowlist before generation or derivation. Unknown language identifiers are rejected at the event boundary.
- The `instance` path adopts an actual unlocked, core-complete MajikKey. The caller transfers key lifecycle ownership to the event.
- The `dangerous-json` path is explicitly named for migration/legacy secret import. It reconstructs through MajikKey's dangerous import API; never use it as routine persistence or accept it implicitly. Object inputs are bounded by depth, node count, per-string length, and aggregate string content; string inputs are size-limited before parsing.
- The event's persisted key is registry-form encrypted `MajikKeyJSON`. Raw private-key fields, mnemonic phrases, and vault passphrases are not part of the event snapshot or MAJIKEVENT V1 wire document.
- Restored event authorities begin locked and require an explicit vault-passphrase unlock.
- Keep vault passphrases out of source control, logs, telemetry, crash reports, and serialized event documents. Use an application-managed secret store.
- For `generate` and `mnemonic` sources, MajikEvent requires 16–4096 characters before calling MajikKey. The 16-character floor is an explicit minimum-length policy, not an entropy estimator; prefer a unique, randomly generated passphrase. MajikKey 1.4.0 itself rejects empty/whitespace and oversized passphrases but does not set a minimum-strength threshold.
- Key-source creation and authority-key rotation failures are returned as sanitized boundary errors without attaching the original MajikKey error or echoing dangerous input. Restore-time encrypted-key parse/reconstruction failures are also sanitized. Do not add raw key material to error messages or logs.

MajikEvent cannot protect a key after the host process, operating system, user account, or application secret store has been compromised. Applications are responsible for endpoint security, access control, backups, and recovery testing.

## Signing roles and trust provisioning

The event-owned key is the event authority signer only. Ticket issuers use separate issuer principals, signer IDs, authority key IDs, and MajikKey accounts, and must be explicitly delegated for a bounded issuance scope.

Signed trust anchor/checkpoint data in a restored event are historical continuity records. Do not treat records embedded in a replaceable event document as an independently trusted root. Provision the root trust anchor out of band and maintain a monotonic rollback checkpoint independently. Verifiers must fail closed on missing, stale, forked, invalid, or rolled-back trust/context state.

MajikEvent now composes MajikTicket 1.0.1's existing coordinator/issuer, verifier/verification service, and redeemer through its public event-ticket lifecycle API. MajikTicket remains the owner of ticket serialization, proof cryptography, validity/signature verification, ticket-wide usage counters, and redemption receipts. A valid draft or verification result is not proof of unused quota or completed admission.

## Admission, seats, benefits, and payment

- A seat assignment is a claim/reference, not a reservation or atomic inventory lock.
- Date/session/inclusion allowlists constrain ticket claims, but MajikTicket V1 does not provide scoped consumption counters for those allowances.
- Applications must enforce seat inventory and per-date/session/inclusion quotas using an atomic store/transaction appropriate to their deployment.
- A purchase reference is not payment proof. Paid benefits must not be granted until the host independently verifies settlement.
- Online join credentials and reusable access secrets must not be placed in public event metadata, display images, or ticket display metadata.
- Cancellation, ticket revocation, successful verification, redemption, and completed admission are distinct states; do not infer one from another.
- Scanner verification must use an independently configured expected EventId and the actual date or session being admitted. A configured gate must match the scanner's actual gate.
- Do not take expectedEventId, calendarDate, sessionId, gateId, or holder identity from the presented ticket as scanner facts. Missing, stale, forked, or otherwise non-current authority context is indeterminate; mismatched event/date/session context is denied.
- Parsing only creates a structured ticket document. It does not authenticate signatures, trust, event context, eligibility, or redemption status.
- Redemption requires the configured atomic RedemptionStore and a separate receipt signer. Keep the receipt-signing fingerprint distinct from the event authority and every issuer/staff/holder signer.
- Redemption accepts only the original valid verification-result object issued by this adapter's verifier/admission service; caller-constructed or copied result objects are rejected.
- The verifier-issued result is immutable and includes the MajikTicket payload digest; the redeemer validates that digest against the exact ticket document.
- Keep the same verifier-issued result object and exact attempt for a retry. MajikTicket's atomic store resolves an existing attempt before enforcing a new ticket-use window, allowing exact replay after expiry.
- Persist the exact redemption attempt before processing; reuse it unchanged with the original verifier-issued result after an uncertain response. MajikTicket's store resolves exact retries to the original signed receipt.

## Persistence and filesystem repository

The portable `EventRepository` contract requires atomic uniqueness for EventId and authority-key fingerprint. A custom adapter must uphold these guarantees transactionally. The Node adapter accepts only a plain own-data-property record, snapshots the bounded byte payload, and rejects accessors before reading record values.

The Node filesystem adapter:

- uses an exclusive lock file and fails closed when a lock is already present;
- commits canonical manifest changes through an atomic replacement;
- stores immutable event payloads and verifies payload length and SHA-256 digest on reads;
- supports same-event authority-key rotation by replacing the fingerprint index;
- does not provide distributed locking, multi-host coordination, authenticated backups, or disaster recovery.

SHA-256 payload integrity is not authenticity. Protect repository directories with operating-system permissions, encrypted storage/backups where appropriate, and restricted process access. A stale `repository.lock` must not be removed automatically: an operator must first establish that no writer remains.

## Safe application practices

1. Keep dependencies within the supported compatibility range and review lockfile changes.
2. Use explicit key-source discriminants; never auto-detect dangerous key JSON.
3. Keep issuer and authority credentials separate.
4. Provision verifier trust roots independently from event documents and tickets.
5. Store generated recovery phrases and vault passphrases separately from event records.
6. Use atomic application storage for seat/quota/redemption state; the MajikTicket FileRedemptionStore is same-host Node storage only.
7. Persist the authority rollback checkpoint independently from the replaceable trust bundle.
8. Retain exact redemption attempts for retry; do not generate a new redemption ID after an uncertain outcome.
9. Avoid logging serialized event bytes, encrypted key JSON, recovery phrases, passphrases, or private operational data.

## Reporting a vulnerability

Please report suspected vulnerabilities through [GitHub Security Advisories](https://github.com/Majikah/majik-event/security/advisories/new). Include the affected version, reproduction steps, impact, and any mitigation discovered. Do not include recovery phrases, private keys, vault passphrases, or live customer data in the report.

We will acknowledge reports through the GitHub advisory workflow and coordinate a fix and disclosure. No response-time SLA is implied by this policy.

## Event lifecycle and display metadata boundaries

Event lifecycle status is explicit domain state; a local clock must not silently change it. A move record is accepted by the aggregate only when its schedule/venue revision references match the current replacement revisions, and move confirmation rechecks those references. Cancellation is exposed as an asynchronous operation that signs the cancelled event context; if signed publication fails, the aggregate rolls its lifecycle state back. Existing ticket revocation is a separate MajikTicket status operation.

EventMetadata is an unsigned display projection. Its parser rejects lifecycle, admission, payment, ownership, cancellation, schedule-state, and online-access fields rather than allowing display extensions to resemble authorization claims. Custom extension property names are screened for secrets and reusable credentials even when suffixed with identifier or reference terms. Do not use EventMetadata to grant access or establish payment, ownership, or authority.

## Runtime integrity and public identity

MajikEvent and EventAuthority construction is guarded by module-private factory tokens. Their public prototypes and constructors are frozen after definition; the Node repository and event eligibility evaluator are likewise frozen where runtime monkey-patching would alter a security boundary. Public authority descriptors contain signer verification material and public identity keys only. Private keys remain inside MajikKey handles and are never projected into ticket metadata or public identity descriptors.


## Developer documentation

- [Installation and implementation guide](INSTALLATION_GUIDE.md) explains authority setup, issuer delegation, ticket issuance, holder authorization boundaries, and scanner configuration.
- [API reference](API_REFERENCE.md) documents the supported import paths and public API.
- [Contributing guide](CONTRIBUTING.md) describes JSDoc, code review, and verification expectations.
