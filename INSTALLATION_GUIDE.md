# Installation and implementation guide

This guide shows an event owner or organizer how to create an event, prepare its ticket-issuing authority, issue event-entry tickets, and configure a scanner. The code uses the current MajikEvent and MajikTicket APIs. It does not assume a hosted service or a future manager class.

## 1. What the SDK does

MajikEvent stores the event's identity, details, dates, sessions, venue, seating, admission rules, content, and event-owned cryptographic authority.

MajikTicket creates and manages the portable ticket document. It handles ticket drafts, signatures, verification, and ticket-wide redemption.

Your application still owns attendee accounts, seat inventory, bookings, checkout, payment settlement, guest lists, notifications, online meeting credentials, and any per-day or per-session quotas.

## 2. Install the packages

Requirements: Node.js 22.12.0 or newer and an ESM TypeScript or JavaScript project.

~~~bash
npm install @majikah/majik-event @majikah/majik-key @majikah/majik-ticket @majikah/majik-signature
~~~

MajikEvent is published as an ESM package. Import the main SDK from the package root:

~~~ts
import { createMajikEvent, createEventTicketLifecycle } from "@majikah/majik-event";
~~~

Use the Node entry point only in a Node.js process:

~~~ts
import { NodeFileEventRepository } from "@majikah/majik-event/node";
~~~

The utility entry point is available separately:

~~~ts
import { parseEventPayload, inspectEventPayload } from "@majikah/majik-event/utils";
~~~

There is no MajikEvent command-line executable in this package. See [CLI_README.md](CLI_README.md).

## 3. Create and configure an event

Create an event with a dedicated key. The easiest setup is the generate option:

~~~ts
import { createMajikEvent } from "@majikah/majik-event";

const created = await createMajikEvent({
  keySource: {
    kind: "generate",
    vaultPassphrase: process.env.EVENT_VAULT_PASSPHRASE!,
    label: "Spring Conference event authority",
  },
  details: {
    name: "Spring Developer Conference",
    description: "A two-day gathering for software builders.",
  },
  category: "conference",
  visibility: "public",
  schedule: {
    timeZone: "Asia/Manila",
    dates: [
      {
        dateId: "day-one",
        calendarDate: "2027-04-01",
        startsAt: "2027-04-01T09:00:00+08:00",
        endsAt: "2027-04-01T18:00:00+08:00",
      },
    ],
  },
  venue: {
    type: "physical",
    venueId: "manila-conference-hall",
    name: "Manila Conference Hall",
    address: {
      city: "Manila",
      country: "Philippines",
      countryCode: "PH",
    },
  },
  admission: {
    attendanceMode: "in-person",
    mode: "general-admission",
    minPartySize: 1,
    maxPartySize: 4,
  },
});

const event = created.event;

// Display this once through a secure recovery flow.
// Never print it to logs, commit it, or store it in ordinary event data.
if ("recoveryPhrase" in created) {
  await secureRecoveryFlow.storeForOwner(created.recoveryPhrase);
}
~~~

The recovery-flow call above is an application placeholder: MajikEvent does not provide a recovery-phrase vault. Your application must protect and back up the phrase before it is lost. A generated event's phrase is returned at creation and is not retained in the event aggregate.

An event starts in the draft state. Once its details and schedule are ready, move it to scheduled:

~~~ts
event.transitionLifecycle({
  to: "scheduled",
  occurredAt: new Date().toISOString(),
  actor: {
    kind: "authority",
    authorityId: event.authorityId,
    signerId: event.authority.identity.signerId,
  },
});
~~~

Do not mark an event scheduled just because its start date has arrived. Lifecycle changes are explicit operations.

### Event creation parameters

| Input | Required? | What it controls | Available choices and notes |
| --- | --- | --- | --- |
| keySource | Yes | Creates or adopts the event's dedicated MajikKey authority. | generate, mnemonic, instance, dangerous-json. Prefer generate or mnemonic. |
| details | Yes | Event name and descriptive presentation fields. | Name is required; details can be updated later. |
| category | No | Broad event classification. | Built-in category or a validated custom category. |
| visibility | No | Event's publication visibility. | Use the supported EventVisibility values, for example public or private. |
| schedule | No | Dates, time zone, and sessions. | One or more dates; optional sessions attach to a dateId. |
| venue | No | Where the event takes place. | physical, online, or hybrid. Do not put passwords or reusable join tokens here. |
| seating | No | The seating layout and seat identifiers. | reserved, general-admission, or mixed. This describes seats; it does not reserve inventory. |
| admission | No | Attendance modality, admission style, party-size bounds, and optional access limits. | in-person, online, or hybrid; reserved, general-admission, or mixed. |
| benefits | No | Included or optional event entitlements. | Use the typed EventBenefitInput structure. Payment settlement and fulfilment are still external. |
| content | No | Hosts, organizers, sponsors, images, tags, and social links. | Public presentation data only. |
| metadataExtensions | No | Application-specific display data. | Safe JSON extension values. Metadata cannot grant access or authority. |

### Key-source choices

| kind | Required values | When to use it |
| --- | --- | --- |
| generate | vaultPassphrase | Let MajikEvent create a new key and return a recovery phrase once. |
| mnemonic | mnemonic, vaultPassphrase | Restore or derive an event key from a protected recovery phrase. |
| instance | an unlocked, core-complete MajikKey | Adopt a key created and managed by your own key-management flow. |
| dangerous-json | MajikKeyDangerousJSON or JSON text | Explicit legacy migration only. The input contains sensitive private-key material. |

The vault passphrase must be 16–4096 characters under the current SDK policy. This is a minimum policy check, not a measure of password strength. Keep it outside source control and logs.

## 4. Prepare the event authority and issuer

Ticket issuance has separate cryptographic roles:

- The event authority signs the event's trust records and context.
- A separate issuer signs tickets under a time-bounded issuer delegation.
- A separate receipt signer signs redemption receipts.

Never reuse one key for these roles.

The following helper creates an issuer key and receipt key, bootstraps the event's signed trust material, enrolls the issuer, prepares a same-host redemption store, and builds the issuer-side lifecycle. It is a complete Node.js example; place it in a server-only module. The example stores operational key handles in process memory for clarity. `secureKeyBackup.storeRecoveryPhrase()` is a host-application placeholder, not an SDK method; replace it with your protected recovery system. Production applications should load and unlock operational keys through their approved secret/key-management service.

~~~ts
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { KeyId, MajikKey } from "@majikah/majik-key";
import { HASH_ALGORITHM_ID, MajikSignature } from "@majikah/majik-signature";
import {
  TICKET_ISSUANCE_SCOPE,
  parseAuthorityKeyId,
  parseIssuerId,
  parseSignerId,
  parseVerifierId,
  type MajikKeySignerBinding,
  type TicketRedemptionReceiptSigner,
} from "@majikah/majik-ticket";
import { FileRedemptionStore } from "@majikah/majik-ticket/node";
import { createEventTicketLifecycle } from "@majikah/majik-event";

const SIGNING_ALGORITHMS = [KeyId.ED25519, KeyId.ML_DSA_87] as const;

function createReceiptSigner(key: MajikKey): TicketRedemptionReceiptSigner {
  return {
    identity: {
      signerId: parseSignerId("conference-receipt-signer"),
      keyId: parseAuthorityKeyId("conference-receipt-key"),
      keyFingerprint: key.fingerprint,
      algorithms: SIGNING_ALGORITHMS,
    },
    async sign(request) {
      const signed = await MajikSignature.v2.sign(
        Uint8Array.from(request.payload),
        key,
        {
          algorithms: [...request.requiredAlgorithms],
          hashAlgorithm: HASH_ALGORITHM_ID.SHA3_512,
          contentType:
            "application/vnd.majikah.mjktix; purpose=ticket-redemption-receipt",
          timestamp: request.timestamp,
        },
      );
      return Object.freeze({
        provider: "@majikah/majik-signature",
        version: 2,
        value: Uint8Array.from(signed.toCBOR()),
      });
    },
  };
}

export async function prepareEventTicketIssuance(event: import("@majikah/majik-event").MajikEvent) {
  const issuerMnemonic = await MajikKey.generateMnemonic(128, "en");
  const receiptMnemonic = await MajikKey.generateMnemonic(128, "en");
  // Back up both phrases through your protected key-management process before discarding them.

  const issuerKey = await MajikKey.create(
    issuerMnemonic,
    process.env.ISSUER_VAULT_PASSPHRASE!,
    "Conference ticket issuer",
  );
  const receiptKey = await MajikKey.create(
    receiptMnemonic,
    process.env.RECEIPT_VAULT_PASSPHRASE!,
    "Conference redemption receipt signer",
  );

  // Application-provided placeholder: back up each phrase in a protected
  // recovery vault before the setup process discards the local variables.
  await secureKeyBackup.storeRecoveryPhrase("conference-issuer", issuerMnemonic);
  await secureKeyBackup.storeRecoveryPhrase("conference-receipt-signer", receiptMnemonic);

  const now = new Date();
  const issuedAt = now.toISOString();
  // Keep the authority manifest and issuer grant valid beyond the planned event dates.
  const validUntil = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();

  const bootstrap = await event.authority.createBootstrap({
    issuedAt,
    validUntil,
    policy: {
      manifestMaxAgeMs: 365 * 24 * 60 * 60 * 1000,
      statusMaxAgeMs: 365 * 24 * 60 * 60 * 1000,
      contextMaxAgeMs: 365 * 24 * 60 * 60 * 1000,
      maxClockSkewMs: 5 * 60 * 1000,
      auditRetentionDays: 365,
      receiptRetentionDays: 365,
    },
    metadataOrigins: [],
  });

  const issuerId = parseIssuerId("conference-box-office");
  const issuerSignerId = parseSignerId("conference-issuer-signer");
  const issuerKeyId = parseAuthorityKeyId("conference-issuer-key");

  const issuerBinding: MajikKeySignerBinding = {
    signerId: issuerSignerId,
    keyId: issuerKeyId,
    role: "issuer",
    key: issuerKey,
    algorithms: SIGNING_ALGORITHMS,
    principalId: issuerId,
  };

  const signingProvider = event.authority.createTicketSigningProvider([
    issuerBinding,
  ]);
  const issuerIdentity = await signingProvider.resolveSigner(issuerSignerId);
  if (!issuerIdentity) {
    throw new Error("Could not resolve the issuer's public identity.");
  }

  const delegated = await event.authority.delegateIssuer({
    issuerId,
    signerId: issuerSignerId,
    scopes: [TICKET_ISSUANCE_SCOPE],
    notBefore: new Date(now.getTime() - 60_000).toISOString(),
    expiresAt: validUntil,
    signer: issuerIdentity,
  });

  const dataDirectory = join(process.cwd(), "data");
  await mkdir(dataDirectory, { recursive: true });

  const redemptionStore = new FileRedemptionStore({
    filePath: join(dataDirectory, "conference-redemptions.mjktix"),
  });
  await redemptionStore.initialize();

  const receiptSigner = createReceiptSigner(receiptKey);

  const lifecycle = await createEventTicketLifecycle(event, {
    trustAnchor: bootstrap.trustAnchor,
    trustBundle: delegated.trustBundle,
    checkpoint: delegated.checkpoint,
    signerBindings: [issuerBinding],
    redemptionStore,
    receiptSigner,
    verifierId: parseVerifierId("conference-box-office"),
  });

  const requiredAlgorithms = SIGNING_ALGORITHMS.filter(
    (algorithm) =>
      event.authority.identity.signer.algorithmCapabilities.includes(algorithm) &&
      issuerIdentity.algorithmCapabilities.includes(algorithm),
  );

  if (requiredAlgorithms.length === 0) {
    throw new Error("Event authority and issuer have no shared signing algorithm.");
  }

  return {
    lifecycle,
    issuerId,
    issuerSignerId,
    issuerKeyId,
    delegated,
    bootstrap,
    redemptionStore,
    receiptSigner,
    requiredAlgorithms,
  };
}
~~~

This helper expects the event authority to be unlocked and the event to be scheduled or ongoing. Store the trust anchor and checkpoint in an application-controlled location that is independent from a replaceable trust bundle. For a separate scanner deployment, transfer authenticated public trust material through your own secure provisioning process.

### Issuer setup parameters

| Value | Purpose | Important rule |
| --- | --- | --- |
| issuerId | Identifies the ticket-issuing principal. | Stable application identity; distinct from the event authority. |
| signerId | Identifies the issuer's signing identity. | Must match the public signer descriptor enrolled in the roster. |
| keyId | Identifies the issuer's signing key. | Keep distinct from the authority and receipt key IDs. |
| scopes | Permissions granted by the event authority. | Include the MajikTicket ticket-issuance scope. |
| notBefore / expiresAt | Defines when the issuer delegation is active. | Delegation cannot outlive the signer key descriptor. |
| trustAnchor | Root identity for verifier trust. | Provision independently; do not trust a ticket or event file to supply it. |
| trustBundle | Current signed manifests, roster, status, and event context. | Refresh it as authority state changes. |
| checkpoint | Monotonic manifest high-water mark. | Store independently to detect stale or rolled-back bundles. |
| redemptionStore | Atomic ticket-wide use counter and receipt storage. | FileRedemptionStore is same-host Node storage, not multi-host coordination. |
| receiptSigner | Signs redemption receipts. | Separate identity and key from authority and issuer signers. |

## 5. Issue a ticket

The event owns the event ID, schedule revision, and admission constraints. The issuer supplies the attendee's ticket-specific rights.

The ticket input has these main parameters:

| Input | Meaning | Examples and constraints |
| --- | --- | --- |
| issuerId | Issuer principal authorized by the event authority. | Use the issuerId returned by your issuer setup. |
| attendanceMode | How the attendee joins. | in-person, online, hybrid. Must agree with event configuration. |
| access | Dates or sessions where this ticket is valid. | dates with timeZone and calendar dates; or sessions with session IDs. |
| partySize | Total people covered by the ticket. | Includes the named attendee. Use either partySize or additionalGuests, not both. |
| additionalGuests | Number of guests in addition to the main attendee. | 0 means one person; 1 means two people; 2 means three people. |
| validity | Ticket time window. | An absolute expiresAt timestamp is required. |
| usage | Ticket-wide redemption allowance. | single, limited with maxRedemptions, or unlimited. |
| signingPolicy | Required authority, issuer, algorithm, roster, and staff signatures. | Authority and issuer are always separate mandatory signers. |
| admissionClass / section / gateId | Optional restrictions or routing information. | Must agree with the event admission configuration. |
| seatAssignments | Seat IDs assigned to this ticket. | Number and IDs must match event seating and party size. MajikEvent does not reserve inventory. |
| inclusions | Entitlements included with the ticket. | Item fulfilment and per-item quota consumption are application responsibilities. |
| holderPolicy | Whether holder proof is required. | Bearer or bound. See the current holder-enrollment limitation below. |
| transferPolicy | Whether the ticket can be transferred. | Non-transferable or transferable with its configured constraints. |
| metadata | Display information for the ticket. | Not an authorization source; do not include secrets. |

### Signing-policy fields

| Field | Purpose | Configuration |
| --- | --- | --- |
| authoritySignerId | Selects the event authority signer. | Read from event.authority.identity.signerId. |
| issuerSignerId | Selects the delegated issuer signer. | Must match the issuer delegation and roster entry. |
| authorityKeyId | Selects the authority signing key. | Read from event.authority.identity.authorityKeyId. |
| issuerKeyId | Selects the issuer signing key. | Must match the issuer binding used during setup. |
| requiredAlgorithms | Exact algorithms required for the signatures. | Use only algorithms supported by both signers; there is no fallback. |
| roster | Binds the ticket policy to an authenticated signer roster. | Use the current delegated.roster version and digest. |
| staff | Adds extra staff signatures on top of authority and issuer signatures. | none, explicit, all-of, or threshold. See the current staff-enrollment limitation below. |

### Holder and staff policy choices

| Policy | Fields | Effect |
| --- | --- | --- |
| Bearer holder | mode: bearer, acceptance: none | The ticket is presented by whoever possesses it. Your app can still associate it with an account in its own database. |
| Bound holder | mode: bound, holderRef, publicKeyFingerprint, acceptance: optional or required | Requires holder identity/key checks. The holder reference and fingerprint must come from your authenticated account/key system. |
| No staff cosign | mode: none | Only the mandatory authority and issuer signers are required. |
| Explicit staff | mode: explicit, requiredSignerIds | Every named staff signer must provide a proof. |
| All-of group | mode: all-of, groupId, rosterVersion | Every authenticated signer in the named group must provide a proof. |
| Threshold group | mode: threshold, groupId, rosterVersion, requiredCount | The configured number of authenticated group members must provide proofs. |

A required algorithm list is an exact policy, not a preference list. Do not add algorithms simply because a runtime supports them; select only algorithms present in both signer descriptors and provision them consistently to verifiers.

A basic issuance function:

~~~ts
import type { EventTicketIssueInput, MajikEvent } from "@majikah/majik-event";

async function issueAndSerialize(
  event: MajikEvent,
  setup: Awaited<ReturnType<typeof prepareEventTicketIssuance>>,
  input: Omit<EventTicketIssueInput, "issuerId" | "signingPolicy">,
) {
  const pending = await setup.lifecycle.issue({
    ...input,
    issuerId: setup.issuerId,
    signingPolicy: {
      authoritySignerId: event.authority.identity.signerId,
      issuerSignerId: setup.issuerSignerId,
      authorityKeyId: event.authority.identity.authorityKeyId,
      issuerKeyId: setup.issuerKeyId,
      requiredAlgorithms: setup.requiredAlgorithms,
      roster: {
        version: setup.delegated.roster.version,
        digest: setup.delegated.roster.digest,
      },
      staff: { mode: "none" },
    },
  });
  const finalized = await setup.lifecycle.finalize(pending);
  return {
    finalized,
    bytes: await setup.lifecycle.serialize(finalized),
  };
}
~~~

## 6. Complete example: reserved-seat event

This example creates a physical event with assigned seats. Your booking or inventory service must reserve the selected seat before ticket issuance and release it if issuance fails.

~~~ts
import { createMajikEvent } from "@majikah/majik-event";

const created = await createMajikEvent({
  keySource: {
    kind: "generate",
    vaultPassphrase: process.env.EVENT_VAULT_PASSPHRASE!,
    label: "Theatre night authority",
  },
  details: { name: "Friday Theatre Night" },
  schedule: {
    timeZone: "Asia/Manila",
    dates: [{
      dateId: "show-one",
      calendarDate: "2027-04-02",
      startsAt: "2027-04-02T19:00:00+08:00",
      endsAt: "2027-04-02T21:30:00+08:00",
    }],
  },
  venue: {
    type: "physical",
    venueId: "grand-theatre",
    name: "Grand Theatre",
    address: { city: "Manila", country: "Philippines", countryCode: "PH" },
  },
  seating: {
    mode: "reserved",
    seats: [{
      seatId: "A-01",
      label: "Row A, Seat 1",
      section: "A",
      row: "A",
    }],
  },
  admission: {
    attendanceMode: "in-person",
    mode: "reserved",
    minPartySize: 1,
    maxPartySize: 1,
    access: {
      mode: "dates",
      timeZone: "Asia/Manila",
      dates: ["2027-04-02"],
    },
  },
});

const event = created.event;
event.transitionLifecycle({
  to: "scheduled",
  occurredAt: new Date().toISOString(),
  actor: {
    kind: "authority",
    authorityId: event.authorityId,
    signerId: event.authority.identity.signerId,
  },
});

const setup = await prepareEventTicketIssuance(event);

// Your inventory service must atomically reserve A-01 before issuing.
await seatInventory.reserve({ eventId: event.eventId, seatId: "A-01" });

const pending = await setup.lifecycle.issue({
  issuerId: setup.issuerId,
  attendanceMode: "in-person",
  access: {
    mode: "dates",
    timeZone: "Asia/Manila",
    dates: ["2027-04-02"],
  },
  partySize: 1,
  validity: { expiresAt: "2027-04-02T21:30:00+08:00" },
  usage: { mode: "single" },
  section: "A",
  seatAssignments: ["A-01"],
  signingPolicy: {
    authoritySignerId: event.authority.identity.signerId,
    issuerSignerId: setup.issuerSignerId,
    authorityKeyId: event.authority.identity.authorityKeyId,
    issuerKeyId: setup.issuerKeyId,
    requiredAlgorithms: setup.requiredAlgorithms,
    roster: {
      version: setup.delegated.roster.version,
      digest: setup.delegated.roster.digest,
    },
    staff: { mode: "none" },
  },
});

const finalized = await setup.lifecycle.finalize(pending);
const ticketBytes = await setup.lifecycle.serialize(finalized);

// Store ticketBytes against the booking in your application database.
// Do not treat a seatAssignments claim as an inventory reservation.
~~~

The SDK validates the seat claim against the event's seating model. It does not lock a seat, prevent two customers from booking the same seat, process a payment, or release inventory on refund.

## 7. Complete example: online event

Online venue information must be safe to display publicly. Keep meeting passwords, private join URLs, access tokens, and per-attendee join credentials in your own access-controlled application service.

~~~ts
import { createMajikEvent } from "@majikah/majik-event";

const created = await createMajikEvent({
  keySource: {
    kind: "generate",
    vaultPassphrase: process.env.EVENT_VAULT_PASSPHRASE!,
    label: "Online workshop authority",
  },
  details: { name: "Online Product Design Workshop" },
  schedule: {
    timeZone: "Asia/Manila",
    dates: [{
      dateId: "workshop-day",
      calendarDate: "2027-04-10",
      startsAt: "2027-04-10T13:00:00+08:00",
      endsAt: "2027-04-10T16:00:00+08:00",
    }],
  },
  venue: {
    type: "online",
    venueId: "design-workshop-room",
    name: "Online workshop room",
    platform: "Hosted webinar",
    publicInfoUrl: "https://example.com/workshop-information",
  },
  admission: {
    attendanceMode: "online",
    mode: "general-admission",
    minPartySize: 1,
    maxPartySize: 3,
    access: {
      mode: "dates",
      timeZone: "Asia/Manila",
      dates: ["2027-04-10"],
    },
  },
});

const event = created.event;
event.transitionLifecycle({
  to: "scheduled",
  occurredAt: new Date().toISOString(),
  actor: {
    kind: "authority",
    authorityId: event.authorityId,
    signerId: event.authority.identity.signerId,
  },
});

const setup = await prepareEventTicketIssuance(event);
const pending = await setup.lifecycle.issue({
  issuerId: setup.issuerId,
  attendanceMode: "online",
  access: {
    mode: "dates",
    timeZone: "Asia/Manila",
    dates: ["2027-04-10"],
  },
  partySize: 1,
  validity: { expiresAt: "2027-04-10T16:30:00+08:00" },
  usage: { mode: "single" },
  signingPolicy: {
    authoritySignerId: event.authority.identity.signerId,
    issuerSignerId: setup.issuerSignerId,
    authorityKeyId: event.authority.identity.authorityKeyId,
    issuerKeyId: setup.issuerKeyId,
    requiredAlgorithms: setup.requiredAlgorithms,
    roster: {
      version: setup.delegated.roster.version,
      digest: setup.delegated.roster.digest,
    },
    staff: { mode: "none" },
  },
});

const finalized = await setup.lifecycle.finalize(pending);
const ticketBytes = await setup.lifecycle.serialize(finalized);

// Your application stores the ticket against the attendee account.
// Your online-access service delivers a private join link only after its own
// authorization checks. Never put a reusable join credential in ticket metadata.
~~~

## 8. Complete example: multi-day event

Use multiple EventDate entries for the days of the event. A ticket can allow several dates, or only selected session IDs.

~~~ts
import { createMajikEvent } from "@majikah/majik-event";

const created = await createMajikEvent({
  keySource: {
    kind: "generate",
    vaultPassphrase: process.env.EVENT_VAULT_PASSPHRASE!,
    label: "Three-day summit authority",
  },
  details: { name: "Three-Day Technology Summit" },
  schedule: {
    timeZone: "Asia/Manila",
    dates: [
      { dateId: "day-one", calendarDate: "2027-05-10" },
      { dateId: "day-two", calendarDate: "2027-05-11" },
      { dateId: "day-three", calendarDate: "2027-05-12" },
    ],
    sessions: [
      {
        sessionId: "opening-keynote",
        dateId: "day-one",
        name: "Opening keynote",
        startsAt: "2027-05-10T09:00:00+08:00",
        endsAt: "2027-05-10T10:00:00+08:00",
      },
      {
        sessionId: "security-workshop",
        dateId: "day-two",
        name: "Security workshop",
        startsAt: "2027-05-11T13:00:00+08:00",
        endsAt: "2027-05-11T16:00:00+08:00",
      },
    ],
  },
  venue: {
    type: "physical",
    venueId: "summit-centre",
    name: "Summit Centre",
    address: { city: "Makati", country: "Philippines", countryCode: "PH" },
  },
  admission: {
    attendanceMode: "in-person",
    mode: "general-admission",
    minPartySize: 1,
    maxPartySize: 4,
  },
});

const event = created.event;
event.transitionLifecycle({
  to: "scheduled",
  occurredAt: new Date().toISOString(),
  actor: {
    kind: "authority",
    authorityId: event.authorityId,
    signerId: event.authority.identity.signerId,
  },
});

const setup = await prepareEventTicketIssuance(event);
const pending = await setup.lifecycle.issue({
  issuerId: setup.issuerId,
  attendanceMode: "in-person",
  access: {
    mode: "dates",
    timeZone: "Asia/Manila",
    dates: ["2027-05-10", "2027-05-11", "2027-05-12"],
  },
  partySize: 1,
  validity: { expiresAt: "2027-05-12T20:00:00+08:00" },
  usage: { mode: "limited", maxRedemptions: 3 },
  signingPolicy: {
    authoritySignerId: event.authority.identity.signerId,
    issuerSignerId: setup.issuerSignerId,
    authorityKeyId: event.authority.identity.authorityKeyId,
    issuerKeyId: setup.issuerKeyId,
    requiredAlgorithms: setup.requiredAlgorithms,
    roster: {
      version: setup.delegated.roster.version,
      digest: setup.delegated.roster.digest,
    },
    staff: { mode: "none" },
  },
});

const finalized = await setup.lifecycle.finalize(pending);
const ticketBytes = await setup.lifecycle.serialize(finalized);
~~~

For a single-session ticket, use the explicit session allowlist instead:

~~~ts
access: {
  mode: "sessions",
  sessionIds: ["security-workshop"],
}
~~~

MajikTicket V1's usage counter is ticket-wide. The example above allows three total redemptions across the ticket; it does not create one counter per day. If you need one scan per date or one scan per session, build that rule into your own atomic admission or inventory service.

## 9. Staff members and multi-person authorization

MajikTicket defines additional staff-signature policy modes:

| Mode | Meaning |
| --- | --- |
| none | No additional staff signatures. Authority and issuer signatures are still required. |
| explicit | Every signer ID listed in requiredSignerIds must sign. |
| all-of | Every member of the configured authenticated signer group must sign. |
| threshold | A configured number of members from the authenticated signer group must sign. |

A ticket that requires named staff proofs uses the staff policy in its signingPolicy and collects the required proofs with EventTicketLifecycle.collectSignature(pending, signerId) before finalization.

**Current limitation:** this version of MajikEvent exposes issuer delegation and revocation, but it does not yet expose a public operation to enroll general staff or holder signers in the authenticated event signer roster. The public bootstrap input supports issuer delegations, not arbitrary staff-group enrollment. Therefore, a multi-staff signing flow cannot yet be completed using only the current public MajikEvent API. Do not switch staff policy on and assume signer bindings alone enroll staff; factory preflight rejects signers absent from the authenticated roster. Use staff mode none until a supported staff-enrollment API is available, or provide an independently supported roster integration through a future compatible release.

This is distinct from issuing multiple tickets to multiple staff members as attendees. You can issue one ordinary ticket per staff attendee using the issuer flow above and associate those tickets with staff accounts in your own application.

## 10. Authorize a ticket holder in your application

MajikEvent does not own your user accounts or guest database. Your application should record which account owns each issued ticket. For example, after the ticket is finalized, save the event ID and ticket ID with the authenticated account ID in your own database:

~~~ts
// Application-owned database call; this is not a MajikEvent method.
await ticketOwnershipStore.assign({
  eventId: event.eventId,
  ticketId: finalized.ticketId,
  accountId: authenticatedAccount.id,
});
~~~

When the user opens the app, authenticate the account first and verify that the account is authorized for the ticket:

~~~ts
// Application-owned lookup and account authorization.
const ownership = await ticketOwnershipStore.findByTicketId(ticketDocument.ticketId);

if (!ownership || ownership.accountId !== authenticatedAccount.id) {
  throw new Error("This ticket is not assigned to the signed-in account.");
}
~~~

For cryptographic holder binding, MajikTicket supports a bound-holder policy containing a holder reference and public-key fingerprint. However, the current MajikEvent public API does not yet expose general holder-signer roster enrollment. Do not claim a cryptographically bound holder workflow is ready until the signer enrollment and holder-key resolution path is provisioned end to end. App-account ownership checks are an application-level control, not a substitute for a holder signature.

## 11. Set up ticket verification and admission

A scanner must receive its trusted authority information independently. It must not accept the presented ticket's own event ID, date, session, or gate as the expected scan context.

For a scanner that also redeems tickets, create an admission service using the trust anchor, current trust bundle, independently retained checkpoint, an atomic store, a verifier ID, and a separate receipt signer:

~~~ts
import {
  createEventTicketAdmissionService,
} from "@majikah/majik-event";
import { parseVerifierId } from "@majikah/majik-ticket";

const scanner = await createEventTicketAdmissionService({
  trustAnchor: setup.bootstrap.trustAnchor,
  trustBundle: setup.delegated.trustBundle,
  checkpoint: setup.delegated.checkpoint,
  verifierId: parseVerifierId("north-gate-scanner"),
  redemptionStore: setup.redemptionStore,
  receiptSigner: setup.receiptSigner,
});

const ticketDocument = await scanner.parse(ticketBytes);

const verification = await scanner.verify(ticketDocument, {
  expectedEventId: event.eventId,
  calendarDate: "2027-04-02",
});

if (verification.status !== "valid" || !verification.eligible) {
  throw new Error("Ticket is not valid for this event scan.");
}

const attempt = scanner.createRedemptionAttempt();
const redemption = await scanner.redeem(
  ticketDocument,
  verification,
  attempt,
);

if (redemption.status !== "redeemed") {
  throw new Error("Ticket use was not redeemed.");
}
~~~

For a session ticket, provide sessionId instead of calendarDate. If the event requires a gate, provide gateId as well. Any holder fingerprint supplied to verification must come from the authenticated presenter, not from the ticket document.

For a read-only check that should not redeem the ticket, use createEventTicketVerifier() instead. Parsing is not verification; verification is not redemption. Do not show a successful admission screen until all required checks and the application's own access/inventory decisions have passed.

Persist the exact redemption attempt and reuse the same verifier-issued result object and attempt if the response is uncertain. Do not create a new attempt just because the network timed out. This is how the store can return the original receipt for an exact retry.

### What the scanner checks

| Value | Where it comes from | Why it matters |
| --- | --- | --- |
| expectedEventId | Scanner configuration | Prevents a ticket for a different event from being accepted. |
| calendarDate | Scanner's trusted local schedule or backend | Required for date-based access. |
| sessionId | Scanner's configured session | Required for session-based access. |
| gateId | Scanner/gate configuration | Required when the event admission specifies a gate. |
| holderPublicKeyFingerprint | Authenticated holder/key service | Used only for bound-holder verification; never trust a value copied from the ticket. |

A FileRedemptionStore instance coordinates local redemption on the same host. It is not a distributed lock service. Multiple disconnected devices or multiple servers require a host-provided RedemptionStore with atomic shared coordination.

## 12. Persistence, schedule changes, and key custody

- Save the event's serialized bytes through a protected persistence layer. A Node filesystem repository is available from the explicit MajikEvent /node entry point.
- Keep the event recovery phrase and vault passphrase out of the event record. Keep a protected backup and test recovery.
- Restoring a serialized event restores its authority key in a locked state. Unlock it explicitly before signing.
- Provision trust anchors and rollback checkpoints independently of ticket bytes and replaceable trust bundles.
- Schedule amendments create new schedule revisions. Ticket access remains bound to the claims and authenticated context used during verification.
- Use the signed-context cancellation operation to cancel an event. Cancellation does not automatically revoke every ticket; ticket revocation is a separate MajikTicket operation.
- Never store reusable online meeting credentials in venue data, metadata, or ticket documents.

## 13. Future MajikEventManager integration

MajikEventManager is a planned application-level orchestrator, not a class exported by this SDK today. Do not import it or design code that assumes it exists.

The intended division is:

| Component | Responsibility |
| --- | --- |
| MajikEvent | Event identity, details, schedule, venue, seating description, admission rules, benefits, lifecycle, and event authority. |
| MajikTicket | Ticket formats, issuance proofs, signature verification, ticket policies, redemption attempts, and receipts. |
| Future ticket SKU/catalogue domain | Products, ticket types, variants, prices, sale windows, and catalogue availability. |
| Future guest/attendee domain | Guest records, app accounts, invitations, ownership, plus-one relationships, and attendee profiles. |
| Host inventory/booking system | Atomic seat allocation, capacity, reservations, and waitlists. |
| Host payment/fulfilment system | Payment settlement, refunds, and delivery of paid add-ons or benefits. |
| Future MajikEventManager | Coordinate the above domains without duplicating their identity, ticket, payment, or inventory rules. |

The future manager should orchestrate domain services and application transactions. It should not become a replacement for MajikEvent's aggregate or MajikTicket's ticket protocol. MajikTicket must remain independent of MajikEvent.

## 14. Further reading

- [README](README.md) — project summary and scope.
- [API_REFERENCE](API_REFERENCE.md) — public exports and detailed signatures.
- [SECURITY](SECURITY.md) — key custody, trust provisioning, and operational boundaries.
- [CONTRIBUTING](CONTRIBUTING.md) — how to contribute.
- [CLI_README](CLI_README.md) — CLI support status.
- [CHANGELOG](CHANGELOG.md) — implementation history.
