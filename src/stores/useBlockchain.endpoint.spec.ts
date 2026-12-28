import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const CONFIGURED = { address: 'https://rest.qbtc.net', provider: 'qbtc' };
const OTHER = { address: 'https://rest2.example', provider: 'other' };
const RETIRED = { address: 'https://api.vultisig.com/qbtc-rpc', provider: 'qbtc' };

const dashboard = vi.hoisted(() => ({ chains: {} as Record<string, any>, length: 1 }));
vi.mock('./useDashboard', () => ({ useDashboard: () => dashboard }));
vi.mock('@/stores', () => ({}));
vi.mock('@/modules/[chain]/block/block', () => ({ useBlockModule: () => ({}) }));

const saved = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => saved.get(k) ?? null,
  setItem: (k: string, v: string) => saved.set(k, v),
});

const { useBlockchain } = await import('./useBlockchain');

const save = (endpoint: object) => saved.set('endpoint-qbtc', JSON.stringify(endpoint));
const configure = (...rest: object[]) => {
  dashboard.chains = { qbtc: { chainName: 'qbtc', assets: [], endpoints: { rest } } };
};

describe('REST endpoint selection', () => {
  let chain: ReturnType<typeof useBlockchain>;

  beforeEach(() => {
    saved.clear();
    setActivePinia(createPinia());
    configure(CONFIGURED);
    chain = useBlockchain();
    chain.chainName = 'qbtc';
  });

  it('uses the configured endpoint on a first visit', () => {
    expect(chain.randomEndpoint('qbtc')).toEqual(CONFIGURED);
  });

  it('replaces a saved endpoint that is no longer configured', async () => {
    save(RETIRED);

    await chain.randomSetupEndpoint();

    expect(chain.endpoint).toEqual(CONFIGURED);
    expect(JSON.parse(saved.get('endpoint-qbtc')!)).toEqual(CONFIGURED);
  });

  it('keeps the endpoint the user picked while it is still configured', () => {
    configure(CONFIGURED, OTHER);
    save(OTHER);

    for (let i = 0; i < 20; i++) expect(chain.randomEndpoint('qbtc')).toEqual(OTHER);
  });

  it('keeps the saved endpoint when the chain has no configured ones', () => {
    dashboard.chains = {};
    save(OTHER);

    expect(chain.randomEndpoint('qbtc')).toEqual(OTHER);
  });
});
