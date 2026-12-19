import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

// Drive the real block poller path: startPolling -> useBaseStore().fetchLatest
// -> CosmosRestClient -> fetchData -> fetch, with only the network mocked.
const fetchMock = vi.hoisted(() => vi.fn());
vi.mock('cross-fetch', () => ({ default: fetchMock }));
const blockchain: { rpc?: unknown } = {};
vi.mock('@/stores', () => ({ useBlockchain: () => blockchain }));
vi.stubGlobal('window', { localStorage: { getItem: () => null } });

const { startPolling } = await import('./poller');
const { CosmosRestClient } = await import('./client');
const { useBaseStore } = await import('@/stores/useBaseStore');

const INTERVAL = 6_000;
const TIMEOUT = 15_000;

function block(height: number) {
  return {
    block_id: { hash: `HASH${height}` },
    block: { header: { chain_id: 'qbtc-1', height: String(height), time: '2026-12-07T00:00:00Z' } },
  };
}

class FakeDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible';
  setVisibility(state: DocumentVisibilityState) {
    this.visibilityState = state;
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

// Network: the first request stalls until aborted, later ones answer with increasing heights.
let inFlight = 0;
let maxInFlight = 0;
let stalledSignal: AbortSignal | undefined;
function mockNetwork() {
  let height = 100;
  fetchMock.mockImplementation((_url: string, init?: { signal?: AbortSignal }) => {
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    const settle = <T>(p: Promise<T>) => p.finally(() => (inFlight -= 1));
    if (fetchMock.mock.calls.length === 1) {
      stalledSignal = init?.signal;
      return settle(
        new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)))
      );
    }
    height += 1;
    const body = block(height);
    return settle(
      Promise.resolve({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => body,
        text: async () => JSON.stringify(body),
      })
    );
  });
}

describe('block polling recovers from a stalled request', () => {
  let doc: FakeDocument;
  let stop: () => void;
  let store: ReturnType<typeof useBaseStore>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setActivePinia(createPinia());
    blockchain.rpc = CosmosRestClient.newDefault('https://rest.example');
    store = useBaseStore();
    fetchMock.mockReset();
    inFlight = 0;
    maxInFlight = 0;
    stalledSignal = undefined;
    mockNetwork();
    doc = new FakeDocument();
    stop = startPolling((signal) => store.fetchLatest(signal), INTERVAL, {
      timeoutMs: TIMEOUT,
      doc: doc as unknown as Document,
    });
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('aborts the stalled request, resumes polling and updates the height, across a hide/show', async () => {
    await vi.advanceTimersByTimeAsync(INTERVAL); // first poll: stalls
    expect(fetchMock).toHaveBeenCalledTimes(1);

    doc.setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(INTERVAL);
    doc.setVisibility('visible'); // a run is still active: no second request
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(stalledSignal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(TIMEOUT - INTERVAL); // deadline of the first run
    expect(stalledSignal?.aborted).toBe(true); // the request itself was cancelled
    expect(store.latest.block?.header?.height).toBeUndefined();

    await vi.advanceTimersByTimeAsync(INTERVAL); // normal cadence resumes
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(store.latest.block.header.height).toBe('101');

    await vi.advanceTimersByTimeAsync(INTERVAL);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(store.latest.block.header.height).toBe('102');
    expect(maxInFlight).toBe(1);
  });

  it('polls immediately on show when the deadline passed while the tab was hidden', async () => {
    await vi.advanceTimersByTimeAsync(INTERVAL); // first poll: stalls
    doc.setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(TIMEOUT); // deadline passes while hidden
    expect(stalledSignal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1); // nothing scheduled while hidden

    doc.setVisibility('visible');
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(store.latest.block.header.height).toBe('101');

    await vi.advanceTimersByTimeAsync(INTERVAL);
    expect(store.latest.block.header.height).toBe('102');
    expect(maxInFlight).toBe(1);
  });
});

describe('startPolling', () => {
  afterEach(() => vi.useRealTimers());

  it('releases a run whose task ignores the abort signal', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const doc = new FakeDocument() as unknown as Document;
    const task = vi.fn().mockReturnValueOnce(new Promise(() => {})).mockResolvedValue(undefined);
    const stop = startPolling(task, INTERVAL, { timeoutMs: TIMEOUT, doc });

    await vi.advanceTimersByTimeAsync(INTERVAL + TIMEOUT + INTERVAL);
    expect(task).toHaveBeenCalledTimes(2);
    stop();
  });
});
