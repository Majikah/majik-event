import type {
  MajikKey,
  MajikKeyDangerousJSON,
  MnemonicLanguage,
} from "@majikah/majik-key";

/**
 * Explicit source used to create or adopt an event's dedicated MajikKey.
 * Prefer generate or mnemonic; dangerous-json is reserved for controlled migration.
 */
export type MajikEventKeySource =
  | {
      readonly kind: "generate";
      readonly vaultPassphrase: string;
      readonly label?: string;
      readonly mnemonicLanguage?: MnemonicLanguage;
    }
  | {
      readonly kind: "mnemonic";
      readonly mnemonic: string;
      readonly vaultPassphrase: string;
      readonly label?: string;
      readonly mnemonicLanguage?: MnemonicLanguage;
    }
  | {
      readonly kind: "instance";
      readonly key: MajikKey;
    }
  | {
      readonly kind: "dangerous-json";
      readonly json: MajikKeyDangerousJSON | string;
    };
