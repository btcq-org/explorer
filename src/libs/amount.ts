import numeral from 'numeral';

/**
 * Pass as `fmt` to `formatBaseAmount` (or use `formatTokenExact` on the
 * formatter store) to render an amount at the full precision of its display
 * unit instead of rounding it with a numeral format.
 */
export const EXACT = 'exact';

/** Below this display-unit magnitude, rounded formats show the exact value instead. */
const SMALL_AMOUNT_THRESHOLD = 0.01;

interface Decimal {
  negative: boolean;
  integer: string; // no leading zeros, at least "0"
  fraction: string; // no trailing zeros, may be empty
}

/**
 * Largest shift `shiftDecimal` will perform. Every legitimate input fits well
 * inside it (JS number strings reach e+308/e-324, Cosmos Decs have 18
 * decimals, denom exponents are typically <= 18), while it stops crafted
 * amounts such as "1e400000000" or bogus metadata exponents from allocating
 * huge strings.
 */
const MAX_SCALE = 1000;

const DECIMAL_RE = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i;

/**
 * Exactly converts a base-unit amount string (an integer such as "123456789",
 * a Cosmos Dec such as "1234.500000000000000000", or a JS number string such
 * as "1e+21") into display units by moving the decimal point `exponent`
 * places. Uses string arithmetic, so no precision is lost for 18-decimal
 * tokens or values above Number.MAX_SAFE_INTEGER. Returns null if `amount`
 * is not a decimal number or the shift exceeds `MAX_SCALE` places.
 */
export function shiftDecimal(amount: string, exponent: number): Decimal | null {
  const match = DECIMAL_RE.exec(String(amount).trim());
  if (!match) return null;
  const [, sign, intPart = '', fracPart = '', exp = '0'] = match;
  if (intPart === '' && fracPart === '') return null;

  const digits = (intPart + fracPart).replace(/^0+/, '');
  // number of digits after the decimal point once shifted
  const scale = fracPart.length + exponent - Number(exp);
  if (!Number.isSafeInteger(scale) || Math.abs(scale) > MAX_SCALE) return null;

  let integer: string;
  let fraction: string;
  if (scale <= 0) {
    integer = digits + '0'.repeat(-scale);
    fraction = '';
  } else {
    const padded = digits.padStart(scale + 1, '0');
    integer = padded.slice(0, padded.length - scale);
    fraction = padded.slice(padded.length - scale);
  }
  integer = integer.replace(/^0+/, '') || '0';
  fraction = fraction.replace(/0+$/, '');
  return { negative: sign === '-', integer, fraction };
}

function groupThousands(integer: string): string {
  return integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Renders a decimal with thousands separators, keeping at most `maxDecimals`
 * fraction digits. Digits beyond that (sub-base-unit remainders of Cosmos
 * DecCoins) are truncated, never rounded up, so the value is not overstated.
 */
function renderDecimal(value: Decimal, maxDecimals: number): string {
  const fraction = value.fraction.slice(0, Math.max(0, maxDecimals)).replace(/0+$/, '');
  const isZero = value.integer === '0' && fraction === '';
  const body = groupThousands(value.integer) + (fraction ? `.${fraction}` : '');
  return value.negative && !isZero ? `-${body}` : body;
}

/**
 * Formats a base-unit amount in its display unit.
 *
 * - `fmt === EXACT`: every digit down to the smallest base unit is shown
 *   (`exponent` fraction digits at most), e.g. "1.00000001" for 8 decimals.
 * - any other `fmt` is a numeral format and is applied as given (rounding and
 *   abbreviations such as "0.0a" are intentional), except that non-zero
 *   amounts below 0.01 are shown exactly so they never collapse to "0".
 *
 * Returns null if `amount` is not a decimal number.
 */
export function formatBaseAmount(amount: string, exponent: number, fmt: string = EXACT): string | null {
  const value = shiftDecimal(amount, exponent);
  if (!value) return null;
  const exact = renderDecimal(value, exponent);
  if (fmt === EXACT) return exact;

  const number = Number(`${value.negative ? '-' : ''}${value.integer}.${value.fraction || '0'}`);
  if (Math.abs(number) < SMALL_AMOUNT_THRESHOLD) return exact;

  const rounded = numeral(number).format(fmt);
  return rounded.includes('NaN') ? exact : rounded;
}

/** Sums base-unit integer amounts without losing precision. Non-integer inputs are ignored. */
export function sumBaseAmounts(amounts: (string | undefined)[]): string {
  return amounts
    .filter((a): a is string => typeof a === 'string' && /^-?\d+$/.test(a.trim()))
    .reduce((total, a) => total + BigInt(a.trim()), BigInt(0))
    .toString();
}
