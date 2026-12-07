import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const fetchCommunityPool = vi.fn();
const formatter = {
  formatTokens: (coins?: { amount: string; denom: string }[]) =>
    (coins || []).map((c) => `${c.amount} ${c.denom}`).join(', ') || '-',
  formatTokenAmount: () => '',
  formatDecimalToPercent: () => '',
};
vi.mock('@/stores', () => ({
  useBlockchain: () => ({ assets: [], current: {} }),
  useCoingecko: () => ({}),
  useBaseStore: () => ({ latest: {} }),
  useBankStore: () => ({ supply: {} }),
  useFormatter: () => formatter,
  useGovStore: () => ({}),
  useDistributionStore: () => ({ fetchCommunityPool }),
  useMintStore: () => ({ fetchInflation: vi.fn(), inflation: '0' }),
  useStakingStore: () => ({ params: { bond_denom: 'qbtc' }, pool: { bonded_tokens: '0' } }),
}));

const { useIndexModule } = await import('./indexStore');

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const pool = (amount: string) => ({ pool: [{ denom: 'qbtc', amount }] });
const flush = () => new Promise((r) => setTimeout(r));

describe('loadDashboard Community Pool with overlapping loads', () => {
  let store: ReturnType<typeof useIndexModule>;
  const card = () => store.stats.find((s: { title: string }) => s.title === 'Community Pool')?.stats;

  beforeEach(() => {
    setActivePinia(createPinia());
    store = useIndexModule();
    fetchCommunityPool.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('keeps the newer balance when an older load fails afterwards', async () => {
    const older = deferred<unknown>();
    const newer = deferred<unknown>();
    fetchCommunityPool.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);

    store.loadDashboard();
    store.loadDashboard();
    newer.resolve(pool('1234.9'));
    await flush();
    older.reject(new Error('Network request failed'));
    await flush();

    expect(store.communityPoolError).toBe(false);
    expect(store.communityPool).toEqual([{ denom: 'qbtc', amount: '1234' }]);
    expect(card()).toBe('1234 qbtc');
  });

  it('keeps the newer error when an older load succeeds afterwards', async () => {
    const older = deferred<unknown>();
    const newer = deferred<unknown>();
    fetchCommunityPool.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);

    store.loadDashboard();
    store.loadDashboard();
    newer.reject(new Error('Network request failed'));
    await flush();
    older.resolve(pool('999'));
    await flush();

    expect(store.communityPoolError).toBe(true);
    expect(store.communityPool).toEqual([]);
    expect(card()).toBe('Unavailable');
  });

  it('a single load still shows its balance or its error', async () => {
    fetchCommunityPool.mockResolvedValueOnce(pool('5'));
    store.loadDashboard();
    await flush();
    expect(card()).toBe('5 qbtc');

    fetchCommunityPool.mockRejectedValueOnce(new Error('HTTP error: 503'));
    store.loadDashboard();
    await flush();
    expect(card()).toBe('Unavailable');
  });
});
