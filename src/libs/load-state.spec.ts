import { createPinia, defineStore, setActivePinia } from 'pinia';
import { createApp } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  actionStatus,
  combineStatus,
  failureStatus,
  trackStoreActions,
  useLoadState,
} from './load-state';

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

const fail = (message: string) => () => Promise.reject(new Error(message));

describe('failureStatus', () => {
  it('only treats a 501 response as unsupported', () => {
    expect(failureStatus(new Error('HTTP error: 501, Not Implemented'))).toBe(
      'unsupported'
    );
    expect(failureStatus(new Error('HTTP error: 501, '))).toBe('unsupported');
    expect(failureStatus(new Error('HTTP error: 500, '))).toBe('error');
    expect(failureStatus(new TypeError('Failed to fetch'))).toBe('error');
  });
});

describe('combineStatus', () => {
  it('is ready only when everything is', () => {
    expect(combineStatus('ready', 'ready')).toBe('ready');
    expect(combineStatus('ready', 'loading')).toBe('loading');
    expect(combineStatus('loading', 'error')).toBe('error');
    expect(combineStatus('error', 'unsupported')).toBe('unsupported');
  });
});

describe('useLoadState', () => {
  it('stays ready while data is fetched again, even if that fails', async () => {
    const { status, track } = useLoadState();
    expect(status.value).toBe('loading');
    await track(() => Promise.resolve());
    expect(status.value).toBe('ready');
    const again = track(fail('HTTP error: 500, '));
    expect(status.value).toBe('ready');
    await again;
    expect(status.value).toBe('ready');
  });

  it('shows the failure and can retry', async () => {
    const { status, track, retry } = useLoadState();
    const request = vi
      .fn()
      .mockRejectedValueOnce(new Error('HTTP error: 500, '))
      .mockResolvedValue(1);
    await track(request);
    expect(status.value).toBe('error');
    retry();
    expect(status.value).toBe('loading');
    await vi.waitFor(() => expect(status.value).toBe('ready'));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('ignores a request that was replaced or reset', async () => {
    const { status, track, reset } = useLoadState();
    const old = track(fail('HTTP error: 500, '));
    reset();
    await old;
    expect(status.value).toBe('loading');
  });
});

describe('trackStoreActions', () => {
  const useBlockchain = defineStore('blockchain', {
    state: () => ({ endpoint: { address: '' } }),
  });
  const useThings = defineStore('things', {
    actions: {
      async load(kind: string, error?: string) {
        if (error) throw new Error(error);
        return kind;
      },
    },
  });

  it('records each action by its name and first argument', async () => {
    const pinia = createPinia().use(trackStoreActions);
    createApp({}).use(pinia);
    setActivePinia(pinia);
    const things = useThings();

    await things.load('a');
    expect(actionStatus('things/load/a')).toBe('loading'); // no endpoint yet

    useBlockchain().endpoint.address = 'https://node.example';
    await things.load('a');
    expect(actionStatus('things/load/a')).toBe('ready');
    await things.load('a', 'HTTP error: 500, ').catch(() => {});
    expect(actionStatus('things/load/a')).toBe('ready');
    await things.load('b', 'HTTP error: 501, ').catch(() => {});
    expect(actionStatus('things/load/b')).toBe('unsupported');

    things.$reset(); // the data is gone, so it isn't "ready" (or empty) anymore
    expect(actionStatus('things/load/a')).toBe('loading');
  });
});
