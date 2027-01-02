import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const fetchMock = vi.hoisted(() => vi.fn());
vi.mock('cross-fetch', () => ({ default: fetchMock }));
vi.mock('./useBlockchain', () => ({ useBlockchain: () => ({}) }));
vi.mock('@/stores', () => ({ coingeckoUrl: 'https://coingecko.example' }));
vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });

const { useDashboard, convertFromLocal } = await import('./useDashboard');

const asset = (coingecko_id?: string) => ({
  base: 'uatom',
  symbol: 'ATOM',
  coingecko_id,
  denom_units: [
    { denom: 'uatom', exponent: 0 },
    { denom: 'atom', exponent: 6 },
  ],
});

const QUOTE = { cosmos: { usd: 4.2, usd_24h_change: -1.5, cny: 30.1, cny_24h_change: -1.4 } };

function response(status: number, body: string) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 429 ? 'Too Many Requests' : 'OK',
    json: async () => JSON.parse(body),
    text: async () => body,
  };
}

describe('loadingPrices', () => {
  let store: ReturnType<typeof useDashboard>;
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    setActivePinia(createPinia());
    fetchMock.mockReset();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    store = useDashboard();
    store.chains = { cosmoshub: { assets: [asset('cosmos')] } } as any;
  });

  it('stores a successful quote', async () => {
    fetchMock.mockResolvedValueOnce(response(200, JSON.stringify(QUOTE)));

    await store.loadingPrices();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('vs_currencies=usd,cny&ids=cosmos');
    expect(store.prices).toEqual(QUOTE);
  });

  it('keeps the last prices when CoinGecko answers 429 with a JSON body', async () => {
    fetchMock
      .mockResolvedValueOnce(response(200, JSON.stringify(QUOTE)))
      .mockResolvedValueOnce(
        response(429, JSON.stringify({ status: { error_code: 429, error_message: "You've exceeded the Rate Limit." } }))
      );

    await store.loadingPrices();
    await store.loadingPrices();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(store.prices).toEqual(QUOTE);
    expect(warn).toHaveBeenCalledWith('CoinGecko prices unavailable:', expect.stringContaining('429'));
  });

  it('keeps the last prices when CoinGecko answers 429 with a plain-text body', async () => {
    fetchMock
      .mockResolvedValueOnce(response(200, JSON.stringify(QUOTE)))
      .mockResolvedValueOnce(response(429, 'Throttled'));

    await store.loadingPrices();
    await expect(store.loadingPrices()).resolves.toBeUndefined();

    expect(store.prices).toEqual(QUOTE);
  });

  it('ignores a 200 response that is not a price quote', async () => {
    fetchMock
      .mockResolvedValueOnce(response(200, JSON.stringify(QUOTE)))
      .mockResolvedValueOnce(response(200, JSON.stringify({ status: { error_code: 429 } })));

    await store.loadingPrices();
    await store.loadingPrices();

    expect(store.prices).toEqual(QUOTE);
  });

  it('makes no request when no asset is listed on CoinGecko', async () => {
    store.chains = { qbtc: { assets: [asset(undefined), asset('')] } } as any;

    await store.loadingPrices();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.prices).toEqual({});
  });
});

describe('displayName', () => {
  let store: ReturnType<typeof useDashboard>;
  beforeEach(() => {
    setActivePinia(createPinia());
    store = useDashboard();
  });

  it('shows the QBTC chain as "QBTC", while its registry name stays lowercase', async () => {
    const { default: qbtc } = await import('../../chains/mainnet/qbtc.json');
    const conf = convertFromLocal(qbtc as any);
    store.chains = { qbtc: conf };

    expect(store.displayName('qbtc')).toBe('QBTC');
    expect(conf.prettyName).toBe('qbtc');
    expect(conf.chainName).toBe('qbtc');
  });

  it('falls back to the registry name, then to the name asked for', () => {
    store.chains = { cosmos: { chainName: 'cosmos', prettyName: 'cosmoshub' } } as any;

    expect(store.displayName('cosmos')).toBe('cosmoshub');
    expect(store.displayName('unknown')).toBe('unknown');
    expect(store.displayName(undefined)).toBe('');
  });
});
