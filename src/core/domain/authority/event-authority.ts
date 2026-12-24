import { MajikKey } from "@majikah/majik-key";
import type { AuthorityId } from "@majikah/majik-ticket";
import type { EventAuthorityIdentity } from "./event-authority-identity.js";
import type { EventAuthorityState } from "./event-authority-state.js";
import { parseEventAuthorityIdentity } from "../../validation/event-authority.js";

export interface EventAuthority {
  readonly authorityId: AuthorityId;
  readonly identity: Readonly<EventAuthorityIdentity>;
  readonly state: Readonly<EventAuthorityState>;

  lock(): void;
  unlock(vaultPassphrase: string): Promise<void>;
}

export interface EventAuthorityCreationOptions {
  readonly key: MajikKey;
  readonly identity: EventAuthorityIdentity;
  readonly rotationRevision?: number;
  /** Internal restore path; public creation still requires an unlocked key. */
  readonly allowLocked?: boolean;
}

class EventAuthorityImpl implements EventAuthority {
  readonly #majikKey: MajikKey;
  readonly #identity: EventAuthorityIdentity;
  readonly #rotationRevision: number;

  readonly authorityId: AuthorityId;

  constructor(options: EventAuthorityCreationOptions) {
    if (!(options.key instanceof MajikKey)) {
      throw new TypeError("EventAuthority requires an actual MajikKey instance.");
    }
    if (!options.key.isCoreComplete) {
      throw new TypeError("EventAuthority requires a core-complete MajikKey.");
    }
    if (!options.allowLocked && !options.key.isUnlocked) {
      throw new TypeError("A newly created EventAuthority requires an unlocked MajikKey.");
    }

    const rotationRevision = options.rotationRevision ?? 0;
    if (!Number.isSafeInteger(rotationRevision) || rotationRevision < 0) {
      throw new RangeError("Authority rotation revision must be a non-negative safe integer.");
    }

    this.#majikKey = options.key;
    this.#identity = parseEventAuthorityIdentity(options.identity, options.key);
    this.#rotationRevision = rotationRevision;
    this.authorityId = this.#identity.authorityId;

    Object.freeze(this);
  }

  get identity(): Readonly<EventAuthorityIdentity> {
    return cloneIdentity(this.#identity);
  }

  get state(): Readonly<EventAuthorityState> {
    return Object.freeze({
      lockState: this.#majikKey.isUnlocked ? "unlocked" : "locked",
      activeAuthorityKeyId: this.#identity.authorityKeyId,
      rotationRevision: this.#rotationRevision
    });
  }

  lock(): void {
    this.#majikKey.lock();
  }

  async unlock(vaultPassphrase: string): Promise<void> {
    if (typeof vaultPassphrase !== "string" || vaultPassphrase.trim().length === 0) {
      throw new TypeError("An event authority vault passphrase is required.");
    }

    if (this.#majikKey.isUnlocked) {
      return;
    }

    await this.#majikKey.unlock(vaultPassphrase);
    if (!this.#majikKey.isUnlocked || !this.#majikKey.isCoreComplete) {
      throw new Error("MajikKey did not restore the complete unlocked authority state.");
    }
  }
}

/**
 * Internal constructor used by the event factory. It is deliberately not
 * re-exported from the package root; consumers obtain EventAuthority through
 * MajikEvent.create() or restore().
 */
export function createEventAuthority(
  options: EventAuthorityCreationOptions
): EventAuthority {
  return new EventAuthorityImpl(options);
}

function cloneIdentity(identity: EventAuthorityIdentity): Readonly<EventAuthorityIdentity> {
  const signer = Object.freeze({
    ...identity.signer,
    algorithmCapabilities: Object.freeze([...identity.signer.algorithmCapabilities]),
    verificationKeys: Object.freeze(identity.signer.verificationKeys.map((key) =>
      Object.freeze({ ...key })
    )),
    ...(identity.signer.scopes === undefined
      ? {}
      : { scopes: Object.freeze([...identity.signer.scopes]) })
  });

  const publicIdentity = Object.freeze({
    ...identity.publicIdentity,
    publicKey: identity.publicIdentity.publicKey.slice(),
    algorithmCapabilities: Object.freeze([...identity.publicIdentity.algorithmCapabilities])
  });

  return Object.freeze({
    ...identity,
    signer,
    publicIdentity
  });
}
