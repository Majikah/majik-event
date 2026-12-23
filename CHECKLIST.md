# MajikEvent Development Checklist

**Status:** Foundation documented; implementation not started.

Use this checklist as the acceptance gate for implementation PRs. A checked item must be backed by code, tests, or reviewed documentation—not by an intention or an unverified example.

## Repository foundation

- [ ] TypeScript ESM package metadata and supported runtime are established.
- [ ] Root exports expose only the intended public API.
- [ ] MajikTicket and MajikKey are direct, version-pinned dependencies.
- [ ] Browser-safe core and Node-specific adapters have explicit boundaries.
- [ ] README, masterplan, design, roadmap, and this checklist stay synchronized.
- [ ] No placeholder API is described as implemented.

## Event identity and aggregate

- [ ] MajikEvent is the aggregate root for one event occurrence.
- [ ] EventId reuses MajikTicket's UUIDv4 EventId type.
- [ ] AuthorityId, MajikKey fingerprint, AuthorityKeyId, and SignerId remain distinct.
- [ ] Event lifecycle, visibility, category, and details are validated value objects.
- [ ] EventId remains stable through schedule amendments and authority-key rotation.
- [ ] A distinct event occurrence receives a new EventId and dedicated key.

## Event-owned MajikKey

- [ ] Generate path uses MajikKey.generateMnemonic(256) and creates a 24-word phrase.
- [ ] Generated and supplied mnemonic paths use MajikKey.create with a required vault passphrase.
- [ ] Valid 12-word and 24-word BIP-39 phrases are accepted.
- [ ] Generated recovery phrase is returned once and never retained in the event aggregate.
- [ ] Existing MajikKey instance path requires an actual MajikKey instance.
- [ ] Existing instance must be unlocked and core-complete.
- [ ] MajikKeyDangerousJSON is accepted only through an explicit dangerous input mode.
- [ ] Dangerous JSON reconstruction uses MajikKey.fromDangerousJSON.
- [ ] Dangerous JSON and raw private material are never logged or stored as normal event state.
- [ ] One MajikKey fingerprint cannot be assigned to more than one event authority.
- [ ] Locked key operations fail closed; no silent fallback key is allowed.
- [ ] Safe persistence uses the encrypted MajikKey JSON representation.
- [ ] Restored keys start locked and require explicit unlock.

## Schedule, venue, and content

- [ ] Schedule has a canonical IANA time zone.
- [ ] Dates and sessions have stable IDs and strict boundaries.
- [ ] Schedule revisions are monotonic and append-only.
- [ ] Every amendment links to the exact predecessor revision/digest.
- [ ] ScheduleRevision is not confused with MajikTicket AuthorityContextReference.revision.
- [ ] Physical, online, and hybrid venue forms are represented explicitly.
- [ ] Join secrets are not embedded in event metadata or tickets.
- [ ] Hosts, sponsors, tags, images, and social links are display/content data only.

## MajikTicket compatibility

- [ ] MajikEvent depends on MajikTicket; MajikTicket does not depend on MajikEvent.
- [ ] Integration uses MajikTicket public exports, not copied or internal protocol code.
- [ ] Event authority signing uses MajikTicket's MajikKeySigningProvider.
- [ ] Public authority identity uses createTicketAuthorityIdentity.
- [ ] Authority records use MajikKeyAuthorityRecordCrypto and MajikTicket's purpose-separated format.
- [ ] Authority signer roster is independently authenticated.
- [ ] TrustResolver never trusts keys from presented ticket bytes.
- [ ] AuthorityContextResolver preserves current/stale/missing/incomplete/forked/invalid results.
- [ ] TicketEligibilityEvaluator compares the signed eventId with independently trusted target event context.
- [ ] Existing event-entry@1 is used without inventing an event-entry@2 profile.
- [ ] Signed event claims and unsigned display metadata remain separate.
- [ ] Ticket expiry is never extended by an event schedule update.
- [ ] Replacement tickets use MajikTicket's supersession relationship when required.

## Security and adversarial tests

- [ ] Invalid checksum or unsupported mnemonic word count is rejected.
- [ ] Invalid mnemonic language is rejected.
- [ ] Missing or weak vault passphrase is rejected by MajikKey validation.
- [ ] Locked MajikKey instance is rejected as an event creation source.
- [ ] Incomplete/legacy MajikKey without required core keys is rejected.
- [ ] Malformed, oversized, or inconsistent dangerous JSON is rejected.
- [ ] Conflicting dangerous secret fields are rejected by MajikKey and never bypassed.
- [ ] Reuse of one MajikKey fingerprint across multiple events is rejected by the event repository/registry.
- [ ] External locking of the adopted key causes signing to fail closed.
- [ ] Wrong event, wrong date/session, stale context, missing context, and forked context never pass eligibility.
- [ ] No raw private key, mnemonic, vault passphrase, or dangerous JSON appears in serialized event output, errors, logs, or ticket data.
- [ ] Public identity descriptors contain public material only.

## Documentation and release

- [ ] API reference is generated from the implemented public exports.
- [ ] Every public class, method, input union, and result is documented.
- [ ] SECURITY.md documents key custody, dangerous JSON handling, and operational limits.
- [ ] Architecture docs show the one-way dependency direction.
- [ ] Compatibility tests run against the exact supported MajikTicket and MajikKey versions.
- [ ] npm run typecheck passes.
- [ ] npm test passes.
- [ ] npm run build passes.
- [ ] npm run test:package passes.
- [ ] Release notes state what is implemented and what remains unsupported.
