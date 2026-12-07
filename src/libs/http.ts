import fetch from 'cross-fetch';

interface SharedResponse {
  ok: boolean;
  status: number;
  statusText: string;
  body: string;
}

// A shared request (headers and body) that takes longer than this is aborted
// and fails for every caller waiting on it.
export const SHARED_REQUEST_TIMEOUT_MS = 30_000;

// Identical requests that are already in flight share one network request.
// Entries are removed as soon as the request settles or times out, so nothing
// is cached and a stalled request can't capture later callers.
const inflight = new Map<string, Promise<SharedResponse>>();

function fetchShared(url: string): Promise<SharedResponse> {
  const existing = inflight.get(url);
  if (existing) return existing;

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Rejects callers even if the transport ignores the abort signal.
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`Request timed out after ${SHARED_REQUEST_TIMEOUT_MS} ms: ${url}`);
      reject(error);
      controller.abort(error);
    }, SHARED_REQUEST_TIMEOUT_MS);
  });
  const request = fetch(url, { signal: controller.signal }).then(async (response) => ({
    ok: response.ok,
    status: response.status,
    statusText: response.statusText,
    body: response.ok ? await response.text() : '',
  }));
  const pending: Promise<SharedResponse> = Promise.race([request, deadline]).finally(() => {
    clearTimeout(timer);
    if (inflight.get(url) === pending) inflight.delete(url);
  });
  inflight.set(url, pending);
  return pending;
}

// Stops waiting for a shared request when `signal` fires, rejecting with its
// reason. The shared request itself is not aborted: other callers waiting on it
// still get the result, and SHARED_REQUEST_TIMEOUT_MS still bounds it.
function untilAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

// Used by CosmosRestClient for all chain REST queries (read-only GETs).
// `signal` lets one caller give up (e.g. the block poller's deadline) without
// cancelling the request for others sharing it.
export async function fetchData<T>(
  url: string,
  adapter: (source: any) => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  const response = await untilAborted(fetchShared(url), signal);
  if (!response.ok) {
    throw new Error(`HTTP error: ${response.status}, ${response.statusText}`);
  }
  // Each caller parses its own copy, so one caller mutating the result can't affect another.
  const data = JSON.parse(response.body);
  return adapter(data);
}

// Usage:
/*
const userAdapter = (source: any): User => {
  return {
    id: source.id,
    name: source.name,
    email: source.email,
  };
};
try {
  const userData = await fetchData<User>("https://jsonplaceholder.typicode.com/users/1", userAdapter);
  console.log(userData); // Output: { id: 1, name: "Leanne Graham", email: "Sincere@april.biz" }
} catch (error) {
  console.error(error.message);
}
// */
export async function get(url: string) {
  return (await fetch(url, { referrerPolicy: 'origin-when-cross-origin' })).json();
}

export async function getB(url: string) {
  return (await fetch(url, { referrerPolicy: 'origin-when-cross-origin' })).arrayBuffer();
}

export async function post(url: string, data: any) {
  const response = await fetch(url, {
    method: 'POST', // *GET, POST, PUT, DELETE, etc.
    // mode: 'cors', // no-cors, *cors, same-origin
    // credentials: 'same-origin', // redirect: 'follow', // manual, *follow, error
    referrerPolicy: 'origin-when-cross-origin', // no-referrer, *no-referrer-when-downgrade, origin, origin-when-cross-origin, same-origin, strict-origin, strict-origin-when-cross-origin, unsafe-url
    headers: {
      'Content-Type': 'application/json',
      Accept: '*/*',
      // 'Accept-Encoding': 'gzip, deflate, br',
    },
    body: JSON.stringify(data), // body data type must match "Content-Type" header
  });
  // const response = axios.post((config ? config.api : this.config.api) + url, data)
  return response.json(); // parses JSON response into native JavaScript objects
}
