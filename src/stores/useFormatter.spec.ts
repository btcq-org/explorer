import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import qbtcConfig from '../../chains/mainnet/qbtc.json';

// The formatter only reaches other stores through these getters; stub them so
// the test doesn't boot the whole app.
const blockchain = { current: { assets: [] as any[] }, rpc: {} };
const dashboard = { chains: {} as Record<string, any>, coingecko: {} };
vi.mock('@/stores', () => ({
  useBlockchain: () => blockchain,
  useDashboard: () => dashboard,
  useBankStore: () => ({}),
  useStakingStore: () => ({}),
}));

const { useFormatter } = await import('./useFormatter');
const { convertFromLocal } = await vi.importActual<typeof import('./useDashboard')>('./useDashboard');

// The real qBTC asset definition, converted the same way the app does.
const qbtcAssets = convertFromLocal(qbtcConfig as any).assets;
const evmAsset = {
  base: 'aevm',
  symbol: 'EVM',
  denom_units: [
    { denom: 'aevm', exponent: 0 },
    { denom: 'evm', exponent: 18 },
  ],
};

describe('useFormatter token formatting', () => {
  let format: ReturnType<typeof useFormatter>;

  beforeEach(() => {
    setActivePinia(createPinia());
    blockchain.current.assets = [...qbtcAssets, evmAsset];
    dashboard.chains = {};
    format = useFormatter();
  });

  describe('formatTokenExact (transaction amounts, balances, supply)', () => {
    it.each([
      ['1', '0.00000001 QBTC'],
      ['100000001', '1.00000001 QBTC'],
      ['123456789', '1.23456789 QBTC'],
      ['99999999', '0.99999999 QBTC'],
      ['5000000000', '50 QBTC'],
      ['28720000', '0.2872 QBTC'],
      ['72100261577406', '721,002.61577406 QBTC'],
    ])('qbtc %s -> %s', (amount, expected) => {
      expect(format.formatTokenExact({ denom: 'qbtc', amount })).toBe(expected);
    });

    it('keeps all 18 decimals', () => {
      expect(format.formatTokenExact({ denom: 'aevm', amount: '1' })).toBe('0.000000000000000001 EVM');
      expect(format.formatTokenExact({ denom: 'aevm', amount: '1000000000000000001' })).toBe(
        '1.000000000000000001 EVM'
      );
    });

    it('formats coin arrays', () => {
      expect(
        format.formatTokensExact([
          { denom: 'qbtc', amount: '1' },
          { denom: 'aevm', amount: '1500000000000000000' },
        ])
      ).toBe('0.00000001 QBTC, 1.5 EVM');
    });

    it('shows unknown denoms raw and exact', () => {
      expect(format.formatTokenExact({ denom: 'ufoo', amount: '1000000000000000001' })).toBe(
        '1,000,000,000,000,000,001 ufoo'
      );
    });

    it('respects withDenom for zero and small amounts', () => {
      expect(format.formatTokenExact({ denom: 'qbtc', amount: '0' }, false).trim()).toBe('0');
      expect(format.formatToken({ denom: 'qbtc', amount: '1' }, false).trim()).toBe('0.00000001');
    });

    it('returns "-" for missing or malformed amounts', () => {
      expect(format.formatTokenExact(undefined)).toBe('-');
      expect(format.formatTokenExact({ denom: 'qbtc', amount: '' })).toBe('-');
      expect(format.formatTokenExact({ denom: 'qbtc', amount: 'abc' })).toBe('-');
    });
  });

  describe('formatToken with rounded formats (dashboard summaries)', () => {
    it('keeps default rounding and abbreviations', () => {
      expect(format.formatToken({ denom: 'qbtc', amount: '5028720000' })).toBe('50.3 QBTC');
      expect(format.formatTokens([{ denom: 'qbtc', amount: '72100261577406' }])).toBe('721.0k QBTC');
      expect(format.formatToken({ denom: 'qbtc', amount: '5028720000' }, true, '0,0')).toBe('50 QBTC');
      expect(format.formatToken2({ denom: 'qbtc', amount: '123456789' })).toBe('1.23 QBTC');
      expect(format.formatTokenAmount({ denom: 'qbtc', amount: '72100261577406' }).trim()).toBe('721,002.6');
    });

    it('shows small amounts exactly instead of 0', () => {
      expect(format.formatToken({ denom: 'qbtc', amount: '1' })).toBe('0.00000001 QBTC');
      expect(format.formatTokens([{ denom: 'qbtc', amount: '123456' }])).toBe('0.00123456 QBTC');
    });

    it("resolves assets globally in 'all' mode", () => {
      blockchain.current.assets = [];
      dashboard.chains = { qbtc: { assets: qbtcAssets } };
      expect(format.formatToken({ denom: 'qbtc', amount: '123456789' }, true, '0,0.[00]', 'all')).toBe('1.23 QBTC');
      expect(format.formatToken({ denom: 'qbtc', amount: '1' }, true, '0,0.[00]', 'all')).toBe('0.00000001 QBTC');
    });
  });
});
