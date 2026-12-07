import { describe, expect, it } from 'vitest';
import numeral from 'numeral';
import { EXACT, formatBaseAmount, shiftDecimal, sumBaseAmounts } from './amount';

/** The formatting logic `formatToken` used before #32/#34, kept to prove parity. */
function legacyFormat(amount: string, exponent: number, fmt: string): string {
  let value = Number(amount);
  if (exponent > 0) value = value / Math.pow(10, exponent);
  if (value < 0.000001) return '0';
  if (value < 0.01) fmt = '0.[000000]';
  return numeral(value).format(fmt);
}

describe('formatBaseAmount — exact mode, 8 decimals (QBTC)', () => {
  it.each([
    ['1', '0.00000001'], // was "0 QBTC"
    ['99', '0.00000099'], // was "0 QBTC"
    ['100000001', '1.00000001'], // was "1 QBTC"
    ['123456789', '1.23456789'], // was "1.234568 QBTC"
    ['99999999', '0.99999999'], // was rounded up to "1 QBTC"
    ['123456', '0.00123456'], // was "0.001235 QBTC" (< 0.01 override)
    ['5000000000', '50'], // #32 MsgDelegate
    ['28720000', '0.2872'], // #32 MsgBeginRedelegate
    ['72100261577406', '721,002.61577406'], // #32 supply
    ['2100000000000000', '21,000,000'], // max supply
    ['2100000000000001', '21,000,000.00000001'],
    ['0', '0'],
  ])('%s base units -> %s', (amount, expected) => {
    expect(formatBaseAmount(amount, 8, EXACT)).toBe(expected);
  });
});

describe('formatBaseAmount — exact mode, 18 decimals', () => {
  it.each([
    ['1', '0.000000000000000001'],
    ['1000000000000000001', '1.000000000000000001'],
    ['123456789012345678901234567890', '123,456,789,012.34567890123456789'],
    ['9007199254740993000000000000000000', '9,007,199,254,740,993'], // > 2^53 display units
    ['999999999999999999', '0.999999999999999999'],
  ])('%s base units -> %s', (amount, expected) => {
    expect(formatBaseAmount(amount, 18, EXACT)).toBe(expected);
  });
});

describe('formatBaseAmount — exact mode, other inputs', () => {
  it('keeps 6-decimal coins exactly as before', () => {
    expect(formatBaseAmount('1', 6, EXACT)).toBe('0.000001');
    expect(formatBaseAmount('1234567891', 6, EXACT)).toBe('1,234.567891');
  });

  it('shows unknown (exponent 0) denoms as exact integers, beyond 2^53', () => {
    expect(formatBaseAmount('1234567', 0, EXACT)).toBe('1,234,567');
    expect(formatBaseAmount('1000000000000000001', 0, EXACT)).toBe('1,000,000,000,000,000,001');
  });

  it('truncates DecCoin sub-base-unit digits instead of rounding them up', () => {
    // rewards are DecCoins with 18 fractional digits of the base unit
    expect(formatBaseAmount('1234.567800000000000000', 8, EXACT)).toBe('0.00001234');
    expect(formatBaseAmount('99999999.999999999999999999', 8, EXACT)).toBe('0.99999999');
    expect(formatBaseAmount('0.500000000000000000', 8, EXACT)).toBe('0');
  });

  it('accepts JS exponent notation, signs and bare fractions', () => {
    expect(formatBaseAmount('1e+21', 18, EXACT)).toBe('1,000');
    expect(formatBaseAmount('1.5e3', 0, EXACT)).toBe('1,500');
    expect(formatBaseAmount('-100000001', 8, EXACT)).toBe('-1.00000001');
    expect(formatBaseAmount('+5', 0, EXACT)).toBe('5');
    expect(formatBaseAmount('.5', 0, EXACT)).toBe('0');
    expect(formatBaseAmount('-0.1', 0, EXACT)).toBe('0'); // no "-0"
  });

  it('rejects non-numeric input', () => {
    for (const bad of ['', ' ', '-', '.', 'abc', '1.2.3', '12abc', 'NaN', 'Infinity', '0x10']) {
      expect(formatBaseAmount(bad, 8, EXACT)).toBeNull();
    }
  });
});

describe('formatBaseAmount — rounded formats', () => {
  it('never collapses small non-zero amounts to 0 or NaN', () => {
    expect(formatBaseAmount('1', 8, '0,0.[0]')).toBe('0.00000001');
    expect(formatBaseAmount('1', 8, '0.0a')).toBe('0.00000001');
    expect(formatBaseAmount('1', 18, '0,0')).toBe('0.000000000000000001');
    expect(formatBaseAmount('123456', 8, '0,0.[00]')).toBe('0.00123456');
  });

  it('shows zero as 0', () => {
    expect(formatBaseAmount('0', 8, '0,0.[0]')).toBe('0');
    expect(formatBaseAmount('0', 8, '0.0a')).toBe('0');
  });

  it('keeps intentional dashboard abbreviations and rounding unchanged', () => {
    expect(formatBaseAmount('72100261577406', 8, '0.0a')).toBe('721.0k');
    expect(formatBaseAmount('2100000000000000', 8, '0.0a')).toBe('21.0m');
    expect(formatBaseAmount('72100261577406', 8, '0,0.[0]')).toBe('721,002.6');
    expect(formatBaseAmount('5028720000', 8, '0,0')).toBe('50');
    expect(formatBaseAmount('123456789', 8, '0,0.[00]')).toBe('1.23');
  });

  it('matches the legacy output for every amount >= 0.01 (6 and 8 decimals)', () => {
    const formats = ['0,0.[0]', '0,0.[00]', '0,0', '0.0a', '0,0.[000000]'];
    const amounts: string[] = [];
    let seed = 42;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let i = 0; i < 2000; i++) {
      const magnitude = Math.floor(rand() * 15) + 4; // 10^4 .. 10^18 base units
      amounts.push(String(Math.floor(rand() * 10 ** magnitude) + 10 ** 6));
    }
    for (const exponent of [6, 8]) {
      for (const amount of amounts) {
        if (Number(amount) / 10 ** exponent < 0.01) continue;
        if (Number(amount) > Number.MAX_SAFE_INTEGER) continue; // legacy lost precision there
        for (const fmt of formats) {
          expect(formatBaseAmount(amount, exponent, fmt), `${amount} e${exponent} ${fmt}`).toBe(
            legacyFormat(amount, exponent, fmt)
          );
        }
      }
    }
  });

  it('matches the legacy output for 6-decimal integer coins below 0.01', () => {
    for (let amount = 1; amount < 10000; amount += 7) {
      expect(formatBaseAmount(String(amount), 6, '0,0.[0]')).toBe(legacyFormat(String(amount), 6, '0,0.[0]'));
    }
  });
});

describe('shiftDecimal', () => {
  it('normalises leading and trailing zeros', () => {
    expect(shiftDecimal('000123000', 3)).toEqual({ negative: false, integer: '123', fraction: '' });
    expect(shiftDecimal('5', 3)).toEqual({ negative: false, integer: '0', fraction: '005' });
  });

  it('accepts the full range of JS number strings', () => {
    expect(shiftDecimal('1.7976931348623157e+308', 0)?.integer).toHaveLength(309);
    expect(shiftDecimal('5e-324', 18)?.fraction).toHaveLength(342);
  });

  // Amounts come from chain data (e.g. any {denom, amount} in a tx message) and
  // exponents from denom metadata; neither may force a huge string allocation.
  it.each([
    ['1e400000000', 0],
    ['1e-400000000', 0],
    ['1e9999999999', 0],
    ['1e99999999999999999999', 0],
    ['1', 4294967295],
    ['1', Number.NaN],
  ])('rejects %s with exponent %s instead of expanding it', (amount, exponent) => {
    expect(shiftDecimal(amount, exponent)).toBeNull();
    expect(formatBaseAmount(amount, exponent)).toBeNull();
  });
});

describe('sumBaseAmounts', () => {
  it('sums exactly beyond Number.MAX_SAFE_INTEGER', () => {
    expect(sumBaseAmounts(['9007199254740993', '1'])).toBe('9007199254740994');
    expect(sumBaseAmounts(['1000000000000000000000', '1'])).toBe('1000000000000000000001');
  });

  it('returns 0 for no entries and ignores non-integers', () => {
    expect(sumBaseAmounts([])).toBe('0');
    expect(sumBaseAmounts(['5', undefined, 'abc', '1.5', ' 7 '])).toBe('12');
  });
});
