/**
 * Runs `task` repeatedly, waiting `intervalMs` after each run settles before
 * starting the next one, so a slow API never has overlapping requests.
 *
 * Polling pauses while the page is hidden (background tab, minimised window)
 * and resumes with an immediate run when it becomes visible again.
 *
 * Returns a function that stops polling.
 */
export function startPolling(
  task: () => Promise<unknown>,
  intervalMs: number,
  doc: Document = document
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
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
    if (stopped || running) return;
    running = true;
    try {
      await task();
    } catch (e) {
      console.error('polling task failed:', e);
    } finally {
      running = false;
    }
    schedule();
  }

  function onVisibilityChange() {
    if (hidden()) {
      clearTimeout(timer);
      timer = undefined;
    } else {
      // The data may be stale after being hidden; refresh right away. (No-op
      // if a run is in flight: that run schedules the next one when it settles.)
      run();
    }
  }

  doc.addEventListener('visibilitychange', onVisibilityChange);
  schedule();

  return () => {
    stopped = true;
    clearTimeout(timer);
    timer = undefined;
    doc.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
