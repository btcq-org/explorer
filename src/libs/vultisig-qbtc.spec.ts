import { describe, expect, it } from 'vitest';
import {
  QBTC_FEE_DENOM,
  QBTC_SIGN_GAS_LIMIT,
  qbtcDefaultFee,
  qbtcFeeAmount,
} from './vultisig-qbtc';

// The public node's floor (cosmos/base/node/v1beta1/config): 0.0025qbtc/gas.
const NODE_MIN_GAS_PRICE = 0.0025;

describe('qbtcFeeAmount', () => {
  it('pays 0.025 qbtc per unit of gas', () => {
    expect(qbtcFeeAmount('300000')).toBe('7500');
    expect(qbtcFeeAmount('500000')).toBe('12500');
    expect(qbtcFeeAmount('900000')).toBe('22500');
  });

  it('rounds a fractional fee up, never down', () => {
    expect(qbtcFeeAmount('1')).toBe('1');
    expect(qbtcFeeAmount('41')).toBe('2');
  });

  it('rejects a gas limit that is not a positive integer', () => {
    for (const gas of ['', '0', '-1', '1.5', 'abc']) {
      expect(() => qbtcFeeAmount(gas)).toThrow('Invalid QBTC gas limit');
    }
  });
});

describe('qbtcDefaultFee', () => {
  it('uses the default gas limit and a fee priced from it', () => {
    expect(qbtcDefaultFee()).toEqual({
      amount: [{ denom: QBTC_FEE_DENOM, amount: '12500' }],
      gas: QBTC_SIGN_GAS_LIMIT,
    });
  });

  it('meets the node minimum for the default and multi-validator gas limits', () => {
    // Regression: a flat 800 qbtc was rejected for gas 500000
    // ("insufficient fees; got: 800qbtc required: 1250qbtc").
    for (const gas of [QBTC_SIGN_GAS_LIMIT, '700000', '2500000']) {
      const fee = Number(qbtcDefaultFee(gas).amount[0].amount);
      expect(fee).toBeGreaterThanOrEqual(
        Math.ceil(Number(gas) * NODE_MIN_GAS_PRICE)
      );
    }
  });

  it('scales the fee with the gas limit it is given', () => {
    const fee = qbtcDefaultFee('700000');
    expect(fee.gas).toBe('700000');
    expect(fee.amount[0].amount).toBe('17500');
  });
});
