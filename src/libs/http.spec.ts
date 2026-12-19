import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.hoisted(() => vi.fn());
vi.mock('cross-fetch', () => ({ default: fetchMock }));

const { fetchData, SHARED_REQUEST_TIMEOUT_MS } = await import('./http');

const url = (path: string) => `https://rest.example/${path}`;
const identity = async (x: any) => x;

function jsonResponse(body: unknown) {
  return { ok: true, status: 200, statusText: 'OK', text: async () => JSON.stringify(body) };
}

// A request that never answers, but rejects once its signal is aborted (like fetch does).
function stalledFetch(_url: string, init?: { signal?: AbortSignal }) {
  return new Promise((_, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
  });
}

describe('fetchData shared in-flight requests', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('times out a stalled shared GET for every caller, aborts it, and lets the next caller start fresh', async () => {
    fetchMock.mockImplementationOnce(stalledFetch);

    const first = fetchData(url('blocks/latest'), identity);
    const second = fetchData(url('blocks/latest'), identity);
    const firstResult = expect(first).rejects.toThrow(/timed out/);
    const secondResult = expect(second).rejects.toThrow(/timed out/);

    expect(fetchMock).toHaveBeenCalledTimes(1); // the two callers share one request
    const signal: AbortSignal = fetchMock.mock.calls[0][1].signal;
    expect(signal.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(SHARED_REQUEST_TIMEOUT_MS);
    await firstResult;
    await secondResult;
    expect(signal.aborted).toBe(true);

    // The stalled entry is gone: a later caller issues a new GET and gets its result.
    fetchMock.mockResolvedValueOnce(jsonResponse({ block: { header: { height: '42' } } }));
    await expect(fetchData(url('blocks/latest'), identity)).resolves.toEqual({ block: { header: { height: '42' } } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].signal.aborted).toBe(false);
  });

  it('still releases callers when the transport ignores the abort signal', async () => {
    fetchMock.mockImplementationOnce(() => new Promise(() => {}));

    const pending = fetchData(url('staking/params'), identity);
    const result = expect(pending).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(SHARED_REQUEST_TIMEOUT_MS);
    await result;

    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: 1 }));
    await expect(fetchData(url('staking/params'), identity)).resolves.toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives each successful caller its own parsed result from one request', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ proposals: [{ id: '1' }, { id: '2' }] }));

    const [a, b] = await Promise.all([fetchData(url('gov/proposals'), identity), fetchData(url('gov/proposals'), identity)]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
    a.proposals.pop();
    expect(b.proposals).toHaveLength(2);
  });

  it('does not keep a deadline timer once the request has settled', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: 1 }));
    await fetchData(url('mint/inflation'), identity);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives a caller with a signal its own request, which the signal cancels', async () => {
    let answer!: (r: unknown) => void;
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    fetchMock.mockImplementationOnce(stalledFetch);

    const shared = fetchData(url('blocks/latest'), identity);
    const controller = new AbortController();
    const own = fetchData(url('blocks/latest'), identity, controller.signal);
    const ownResult = expect(own).rejects.toThrow('poll deadline');
    expect(fetchMock).toHaveBeenCalledTimes(2); // not merged into the shared request
    const ownSignal: AbortSignal = fetchMock.mock.calls[1][1].signal;
    expect(ownSignal).toBe(controller.signal);

    controller.abort(new Error('poll deadline'));
    await ownResult;
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false); // the shared request carries on

    answer(jsonResponse({ height: '7' }));
    await expect(shared).resolves.toEqual({ height: '7' });
  });
});
