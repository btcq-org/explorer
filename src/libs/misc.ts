import { sha256 } from '@noble/hashes/sha256';
import { toHex } from '@cosmjs/encoding';
import { AuthInfo, TxBody, TxRaw } from 'cosmjs-types/cosmos/tx/v1beta1/tx';

export function newPageRequest(param: {
  key?: Uint8Array;
  limit?: number;
  offset?: number;
  countTotal?: boolean;
  reverse?: boolean;
}) {
  return param;
}

export function hashTx(raw: Uint8Array) {
  return toHex(sha256(raw)).toUpperCase();
}

// `decodeTxRaw` and `parseCoins` are local copies of the @cosmjs/proto-signing
// helpers. Importing them from @cosmjs/proto-signing or @cosmjs/stargate pulls
// those packages' index modules into the bundle, and with them @cosmjs/crypto
// and libsodium (~1.7 MB minified), which the explorer never uses.

export interface DecodedTxRaw {
  readonly authInfo: AuthInfo;
  readonly body: TxBody;
  readonly signatures: readonly Uint8Array[];
}

/** Decodes a serialized TxRaw (the bytes stored in a block) — same as @cosmjs/proto-signing's decodeTxRaw. */
export function decodeTxRaw(tx: Uint8Array): DecodedTxRaw {
  const txRaw = TxRaw.decode(tx);
  return {
    authInfo: AuthInfo.decode(txRaw.authInfoBytes),
    body: TxBody.decode(txRaw.bodyBytes),
    signatures: txRaw.signatures,
  };
}

/**
 * Parses a comma-separated coin string such as "1000uatom,5ibc/ABC" — same as
 * @cosmjs/amino's parseCoins (re-exported by @cosmjs/stargate).
 */
export function parseCoins(input: string): { amount: string; denom: string }[] {
  return input
    .replace(/\s/g, '')
    .split(',')
    .filter(Boolean)
    .map((part) => {
      // Denom regex from Stargate (https://github.com/cosmos/cosmos-sdk/blob/v0.42.7/types/coin.go#L599-L601)
      const match = part.match(/^([0-9]+)([a-zA-Z][a-zA-Z0-9/]{2,127})$/);
      if (!match) throw new Error('Got an invalid coin string');
      return {
        amount: match[1].replace(/^0+/, '') || '0',
        denom: match[2],
      };
    });
}
