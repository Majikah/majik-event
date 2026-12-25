# MajikEvent

[![Developed by Zelijah](https://img.shields.io/badge/Developed%20by-Zelijah-red?logo=github&logoColor=white&style=for-the-badge)](https://thezelijah.world) ![GitHub Sponsors](https://img.shields.io/github/sponsors/jedlsf?style=for-the-badge&label=Sponsors&link=https%3A%2F%2Fgithub.com%2Fsponsors%2Fjedlsf)

![npm](https://img.shields.io/npm/v/@majikah/majik-event) ![npm downloads](https://img.shields.io/npm/dm/@majikah/majik-event) [![Socket Badge](https://badge.socket.dev/npm/package/@majikah/majik-event)](https://badge.socket.dev/npm/package/@majikah/majik-event) [![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0) ![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue)

[![IANA MJKTIX](https://img.shields.io/badge/IANA-vnd.majikah.mjktix-green?style=for-the-badge)](https://www.iana.org/assignments/media-types/application/vnd.majikah.mjktix)

**An event-domain SDK for events with their own verifiable identity and authority.**

MajikEvent models one event occurrence: its identity, details, schedule, sessions, venue, seating, admission rules, benefits, public content, lifecycle, and event-owned cryptographic authority. It integrates with MajikTicket for portable ticket issuance, verification, and redemption.

MajikEvent is a library, not a ticket marketplace or hosted event platform. It does not provide checkout, payment settlement, guest accounts, seat inventory, online meeting credentials, or distributed scanner coordination.


## Install

Requires Node.js 22.12.0 or newer. The package is ESM.

~~~bash
npm install @majikah/majik-event
~~~

For applications that directly manage keys, tickets, signatures, or the ticket redemption store, install those packages as direct dependencies too:

~~~bash
npm install @majikah/majik-key @majikah/majik-ticket @majikah/majik-signature
~~~

## Create an event

~~~ts
import { createMajikEvent } from "@majikah/majik-event";

const created = await createMajikEvent({
  keySource: {
    kind: "generate",
    vaultPassphrase: process.env.EVENT_VAULT_PASSPHRASE!,
    label: "Majikah Solutions OPC",
  },
  details: {
    name: "Majikah Conference",
    description: "A gathering for investors, stakeholders, and software builders.",
  },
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
    venueId: "smx-convention-center",
    name: "SMX Convention Center",
    address: {
      city: "Pasay",
      country: "Philippines",
      countryCode: "PH",
    },
  },
});

const event = created.event;

// Protect the generated recovery phrase through a separate recovery flow.
// It is returned once and is not retained in the event aggregate.
if ("recoveryPhrase" in created) {
  await secureRecoveryFlow.storeForOwner(created.recoveryPhrase);
}
~~~

The recovery storage call is an application-provided placeholder. MajikEvent does not operate a recovery vault. Never log or commit a recovery phrase or vault passphrase.

## Package entry points

| Import | Purpose |
| --- | --- |
| **@majikah/majik-event** | Event aggregate, factories, authority contracts, ticket lifecycle/verifier/admission composition, and public domain types. |
| **@majikah/majik-event/node** | Node.js filesystem event repository. |
| **@majikah/majik-event/utils** | Pure utilities and MAJIKEVENT payload helpers. |

There is no MajikEvent CLI or package executable in this release. This project is used through JavaScript/TypeScript imports. See [CLI_README.md](CLI_README.md).

## Event and ticket responsibilities

MajikEvent owns event identity and event-domain state. MajikTicket owns ticket documents and their protocol, issuance proofs, signature verification, ticket-wide redemption, and signed receipts.

Ticket issuance uses a dedicated event authority and a separate, explicitly delegated issuer identity. A scanner uses independently provisioned trust material and actual scan context; it should not trust the presented ticket to tell it which event or gate it is scanning.

Seat assignment fields describe the seat claim. They do not reserve inventory. Payment settlement, booking, guest/account ownership, per-date or per-session quotas, online join credentials, and multi-host redemption storage remain application responsibilities.

The current MajikEvent API does not expose a public operation for enrolling arbitrary staff or holder signers in the event's authenticated signer roster. MajikTicket defines staff-signature policy types, but a full multi-staff signing flow is not yet available through the current public MajikEvent API. See the installation guide for details.

## Documentation

| Guide | What it covers |
| --- | --- |
| [Installation and implementation guide](INSTALLATION_GUIDE.md) | Event owner setup, authority bootstrap, issuer delegation, ticket issuance, seat/online/multi-day examples, holder authorization, and scanner verification. |
| [API reference](API_REFERENCE.md) | Public exports, factory functions, methods, types, protocol helpers, and export inventory. |
| [Security policy](SECURITY.md) | Key custody, signer separation, trust provisioning, admission boundaries, and persistence limits. |
| [CLI guide](CLI_README.md) | Confirms the current SDK has no CLI and lists repository maintenance scripts. |
| [Contributing](CONTRIBUTING.md) | Development environment, verification, JSDoc, and pull request expectations. |
| [Agent guidance](AGENTS.md) | Repository architecture and instructions for coding agents. |
| [Changelog](CHANGELOG.md) | Changes and known V1 limitations. |

## Future orchestration

A future MajikEventManager may coordinate MajikEvent, MajikTicket, ticket SKUs, guest identities, inventory, and fulfilment at the application layer. MajikEventManager is not exported or implemented in this release. MajikTicket must remain independent of MajikEvent, and the manager must not duplicate ticket protocol behavior.

## Related projects

- [MajikTicket](https://github.com/Majikah/majik-ticket) — portable ticket protocol and SDK.
- [MajikKey](https://github.com/Majikah/majik-key) — cryptographic identity and key management.

---

## License

[Apache-2.0](LICENSE) — free for personal and commercial use.

---

## Author

Developed by **Josef Elijah Fabian (Zelijah)** | [Majikah Solutions OPC](https://majikah.solutions/about)

**Developer**: [Josef Elijah Fabian](https://github.com/jedlsf)

**GitHub**: [https://github.com/Majikah](https://github.com/Majikah)

**Project Repository**: [https://github.com/Majikah/majik-event](https://github.com/Majikah/majik-event)

---

## Contact

- **Business Email**: [business@majikah.solutions](mailto:business@majikah.solutions)
- **Official Website**: [https://www.thezelijah.world](https://www.thezelijah.world)
- **Majikah Ecosystem**: [https://majikah.solutions](https://majikah.solutions)
