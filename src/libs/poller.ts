export interface PollingOptions {
  /**
   * A run that hasn't settled after this long is aborted (its signal fires,
   * cancelling the underlying requests) and polling carries on as usual.
   */
  timeoutMs?: number;
  doc?: Document;
}

export const DEFAULT_POLL_TIMEOUT_MS = 15_000;

/**
 * Runs `task` repeatedly, waiting `intervalMs` after each run settles before
 * starting the next one, so a slow API never has overlapping requests.
 *
 * Each run gets an AbortSignal that fires after `timeoutMs`; the task should
 * pass it to its network requests. A run that times out is abandoned, so a
 * stalled request can't stop polling.
 *
 * Polling pauses while the page is hidden (background tab, minimised window)
 * and resumes with an immediate run when it becomes visible again.
 *
 * Returns a function that stops polling.
 */
export function startPolling(
  task: (signal: AbortSignal) => Promise<unknown>,
  intervalMs: number,
  { timeoutMs = DEFAULT_POLL_TIMEOUT_MS, doc = document }: PollingOptions = {}
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // The run in progress, if any. Only one run is active at a time.
  let active: AbortController | undefined;
  let stopped = false;

  const hidden = () => doc.visibilityState === 'hidden';

  function schedule() {
    clearTimeout(timer);
    timer = undefined;
    if (stopped || hidden()) return;
    timer = setTimeout(run, intervalMs);
  }

  async function run() {
    timer = undefined;
    if (stopped || active) return;
    const controller = new AbortController();
    active = controller;
    const { signal } = controller;
    const deadline = setTimeout(
      () =>
        controller.abort(
          new Error(`polling task timed out after ${timeoutMs} ms`)
        ),
      timeoutMs
    );
    // Settles when the signal fires, even if the task ignores it.
    const aborted = new Promise<never>((_, reject) =>
      signal.addEventListener('abort', () => reject(signal.reason), {
        once: true,
      })
    );
    try {
      await Promise.race([task(signal), aborted]);
    } catch (e) {
      if (!stopped) console.error('polling task failed:', e);
    } finally {
      clearTimeout(deadline);
    }
    if (active !== controller) return;
    active = undefined;
    schedule();
  }

  function onVisibilityChange() {
    if (hidden()) {
      clearTimeout(timer);
      timer = undefined;
    } else {
      // The data may be stale after being hidden; refresh right away. (No-op
      // if a run is in flight: that run schedules the next one when it
      // settles or times out.)
      run();
    }
  }

  doc.addEventListener('visibilitychange', onVisibilityChange);
  schedule();

  return () => {
    stopped = true;
    clearTimeout(timer);
    timer = undefined;
    active?.abort(new Error('polling stopped'));
    active = undefined;
    doc.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
