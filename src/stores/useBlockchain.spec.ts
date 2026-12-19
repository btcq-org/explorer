import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

// Startup with the real chain, staking and mint stores and the real REST
// client; only the network and the unrelated stores are stubbed.
const fetchMock = vi.hoisted(() => vi.fn());
vi.mock('cross-fetch', () => ({ default: fetchMock }));

const real: Record<string, any> = {};
const communityPool = vi.fn(async () => ({ pool: [] }));
vi.mock('@/stores', () => ({
  useBlockchain: () => real.useBlockchain(),
  useMintStore: () => real.useMintStore(),
  useStakingStore: () => real.useStakingStore(),
  useWalletStore: () => ({ $reset() {} }),
  useBankStore: () => ({ initial() {} }),
  useBaseStore: () => ({ initial() {} }),
  useGovStore: () => ({ initial() {} }),
  useDistributionStore: () => ({ initial() {}, fetchCommunityPool: communityPool }),
  useCoingecko: () => ({}),
  useFormatter: () => ({}),
}));
vi.mock('./useDashboard', () => ({
  useDashboard: () => ({ chains: { qbtc: { chainName: 'qbtc', assets: [] } }, length: 1 }),
}));
vi.mock('@/modules/[chain]/block/block', () => ({ useBlockModule: () => ({ initial() {} }) }));
const storage = { getItem: () => null, setItem() {} };
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { localStorage: storage });

const { CosmosRestClient } = await import('@/libs/client');
real.useBlockchain = (await import('./useBlockchain')).useBlockchain;
real.useMintStore = (await import('./useMintStore')).useMintStore;
real.useStakingStore = (await import('./useStakingStore')).useStakingStore;
const { useIndexModule } = await import('@/modules/[chain]/indexStore');

const INFLATION_PATH = '/cosmos/mint/v1beta1/inflation';
const PARAMS_PATH = '/cosmos/staking/v1beta1/params';

const json = (body: unknown) => ({
  ok: true,
  status: 200,
  statusText: 'OK',
  json: async () => body,
  text: async () => JSON.stringify(body),
});
const unavailable = () => ({
  ok: false,
  status: 503,
  statusText: 'Service Unavailable',
  json: async () => ({}),
  text: async () => '{}',
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

// Routes the mocked network; `params` decides how the staking params request answers.
function network(params: () => Promise<unknown>) {
  fetchMock.mockImplementation(async (url: string) => {
    const path = new URL(url).pathname;
    if (path === INFLATION_PATH) return json({ inflation: '0.071300000000000000' });
    if (path === PARAMS_PATH) return params();
    if (path === '/cosmos/staking/v1beta1/pool') return json({ pool: { bonded_tokens: '1', not_bonded_tokens: '0' } });
    return json({ validators: [], pagination: { next_key: null, total: '0' } });
  });
}

const inflationRequests = () =>
  fetchMock.mock.calls.filter(([url]) => new URL(url).pathname === INFLATION_PATH).length;

describe('startup loads inflation once, independently of staking', () => {
  let chain: ReturnType<typeof real.useBlockchain>;

  beforeEach(() => {
    setActivePinia(createPinia());
    fetchMock.mockReset();
    chain = real.useBlockchain();
    chain.chainName = 'qbtc';
    chain.rpc = CosmosRestClient.newDefault('https://rest.example');
  });

  async function loadDashboardAfter(startup: Promise<unknown>) {
    await startup.catch(() => {});
    await useIndexModule().loadDashboard();
    await vi.waitFor(() => expect(real.useMintStore().inflation).toBe('0.071300000000000000'));
  }

  it('healthy staking', async () => {
    network(async () => json({ params: { bond_denom: 'qbtc' } }));

    await loadDashboardAfter(chain.initial());

    expect(inflationRequests()).toBe(1);
  });

  it('slow staking', async () => {
    const params = deferred<unknown>();
    network(() => params.promise);

    const startup = chain.initial();
    await vi.waitFor(() => expect(real.useMintStore().inflation).toBe('0.071300000000000000'));
    expect(inflationRequests()).toBe(1); // before staking has answered

    params.resolve(json({ params: { bond_denom: 'qbtc' } }));
    await loadDashboardAfter(startup);

    expect(inflationRequests()).toBe(1);
  });

  it('failed staking (HTTP 503)', async () => {
    network(async () => unavailable());

    const startup = chain.initial();
    await expect(startup).rejects.toThrow(/503/);
    await loadDashboardAfter(startup);

    expect(inflationRequests()).toBe(1);
  });
});
