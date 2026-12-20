// Delay before a typed/pasted tx hash is searched automatically.
export const TX_SEARCH_DEBOUNCE_MS = 1000;

const HASH_REG = /^[A-F\d]{64}$/;

/**
 * Normalize user input into a Cosmos tx hash (64 uppercase hex chars).
 * Accepts surrounding whitespace, a `0x` prefix and lowercase hex.
 * Returns null when the input is not a valid tx hash.
 */
export function normalizeTxHash(input: string): string | null {
  const hash = input.trim().replace(/^0x/i, '').toUpperCase();
  return HASH_REG.test(hash) ? hash : null;
}

/**
 * Debounce a callback; `flush` runs the pending call now, `cancel` drops it.
 */
export function debounce<A extends unknown[]>(fn: (...args: A) => void, wait: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: A | undefined;
  const cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    pending = undefined;
  };
  const flush = () => {
    if (pending === undefined) return;
    const args = pending;
    cancel();
    fn(...args);
  };
  const call = (...args: A) => {
    cancel();
    pending = args;
    timer = setTimeout(flush, wait);
  };
  return Object.assign(call, { cancel, flush });
}
