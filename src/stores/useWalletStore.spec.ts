import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

// Stub the stores and app modules the wallet and formatter stores reach for,
// so the test doesn't boot the whole app.
const evmAsset = {
  base: 'aevm',
  symbol: 'EVM',
  denom_units: [
    { denom: 'aevm', exponent: 0 },
    { denom: 'evm', exponent: 18 },
  ],
};
const blockchain = { current: { assets: [evmAsset] }, rpc: {}, defaultHDPath: 'test' };
const staking = { params: { bond_denom: 'aevm' } };
vi.mock('./useBlockchain', () => ({ useBlockchain: () => blockchain }));
vi.mock('./useStakingStore', () => ({ useStakingStore: () => staking }));
vi.mock('@/libs/keplr', () => ({ suggestKeplrChain: vi.fn() }));
vi.mock('@/router', () => ({ default: {} }));
vi.mock('@/stores', () => ({
  useBlockchain: () => blockchain,
  useDashboard: () => ({ chains: {}, coingecko: {} }),
  useBankStore: () => ({}),
  useStakingStore: () => staking,
}));

const { useWalletStore } = await import('./useWalletStore');
const { useFormatter } = await import('./useFormatter');

const delegation = (amount: string) => ({ balance: { denom: 'aevm', amount } }) as any;
const unbonding = (...balances: string[]) => ({ entries: balances.map((balance) => ({ balance })) }) as any;

describe('useWalletStore totals keep full precision', () => {
  let wallet: ReturnType<typeof useWalletStore>;
  let format: ReturnType<typeof useFormatter>;

  beforeEach(() => {
    setActivePinia(createPinia());
    wallet = useWalletStore();
    format = useFormatter();
  });

  it('stakingAmount', () => {
    wallet.delegations = [delegation('1000000000000000001')];
    expect(wallet.stakingAmount).toEqual({ amount: '1000000000000000001', denom: 'aevm' });
    expect(format.formatTokenExact(wallet.stakingAmount)).toBe('1.000000000000000001 EVM');

    wallet.delegations = [delegation('1000000000000000001'), delegation('2000000000000000002')];
    expect(format.formatTokenExact(wallet.stakingAmount)).toBe('3.000000000000000003 EVM');
  });

  it('unbondingAmount', () => {
    wallet.unbonding = [unbonding('1000000000000000001')];
    expect(wallet.unbondingAmount).toEqual({ amount: '1000000000000000001', denom: 'aevm' });
    expect(format.formatTokenExact(wallet.unbondingAmount)).toBe('1.000000000000000001 EVM');

    wallet.unbonding = [unbonding('1000000000000000001', '1'), unbonding('2000000000000000002')];
    expect(format.formatTokenExact(wallet.unbondingAmount)).toBe('3.000000000000000004 EVM');
  });

  it('is zero with nothing delegated or unbonding', () => {
    expect(wallet.stakingAmount).toEqual({ amount: '0', denom: 'aevm' });
    expect(wallet.unbondingAmount).toEqual({ amount: '0', denom: 'aevm' });
  });
});
