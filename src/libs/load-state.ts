import { reactive, ref } from 'vue';
import type { PiniaPluginContext } from 'pinia';

/**
 * What a box that fetches data should show.
 *
 * `ready` is kept once reached: polling, paging or a later failure must not
 * replace data that is already on screen with a skeleton or an error.
 */
export type LoadStatus = 'loading' | 'ready' | 'error' | 'unsupported';

/** 501 means the node doesn't have this module, so trying again can't help. */
export function failureStatus(error: unknown): 'error' | 'unsupported' {
  const message = error instanceof Error ? error.message : String(error);
  // Thrown by fetchData() in src/libs/http.ts.
  return /HTTP error: 501\b/.test(message) ? 'unsupported' : 'error';
}

/** One status for a box that needs several requests. */
export function combineStatus(...all: LoadStatus[]): LoadStatus {
  return (
    (['unsupported', 'error', 'loading'] as const).find((x) =>
      all.includes(x)
    ) || 'ready'
  );
}

/** Status of the requests made by one component. */
export function useLoadState() {
  const status = ref<LoadStatus>('loading');
  let latest = 0;
  let request: (() => Promise<unknown>) | undefined;

  async function track(next: () => Promise<unknown>) {
    const id = ++latest;
    request = next;
    if (status.value !== 'ready') status.value = 'loading';
    try {
      await next();
      if (id === latest) status.value = 'ready';
    } catch (error) {
      console.warn('Request failed:', error);
      if (id === latest && status.value !== 'ready')
        status.value = failureStatus(error);
    }
  }

  /** Runs the last request again. */
  function retry() {
    if (request) track(request);
  }

  /** For a page that switches to another item: its first load starts over. */
  function reset() {
    latest++;
    status.value = 'loading';
  }

  return { status, track, retry, reset };
}

const actions = reactive({} as Record<string, LoadStatus>);

/**
 * Status of a store action, e.g. `actionStatus('stakingStore/fetchPool')`.
 * When the first argument is a string it's part of the key:
 * `actionStatus('govStore/fetchProposals/2')`.
 */
export function actionStatus(key: string): LoadStatus {
  return actions[key] || 'loading';
}

/**
 * Pinia plugin that records the status of every store action. It only watches
 * the actions: what they request and store is unchanged.
 */
export function trackStoreActions({ store, pinia }: PiniaPluginContext) {
  // A reset wipes the store's data, so what was ready is loading again.
  const reset = store.$reset;
  store.$reset = () => {
    Object.keys(actions)
      .filter((key) => key.startsWith(`${store.$id}/`))
      .forEach((key) => delete actions[key]);
    reset.call(store);
  };
  store.$onAction(({ name, args, after, onError }) => {
    // Before the endpoint is known, actions finish without requesting anything.
    if (!pinia.state.value.blockchain?.endpoint?.address) return;
    const key = [
      store.$id,
      name,
      ...(typeof args[0] === 'string' ? [args[0]] : []),
    ].join('/');
    if (actions[key] !== 'ready') actions[key] = 'loading';
    after(() => {
      actions[key] = 'ready';
    });
    onError((error) => {
      if (actions[key] !== 'ready') actions[key] = failureStatus(error);
    });
  }, true);
}
