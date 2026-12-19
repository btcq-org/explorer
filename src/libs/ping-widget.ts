/**
 * On-demand loader for the @ping-pub/widget web components
 * (<ping-connect-wallet>, <ping-tx-dialog>, <ping-token-convert>).
 *
 * The widget bundle is ~1.3 MB compressed, so instead of loading it on every
 * page view we load it the first time the user is about to open one of its
 * modals. Those modals are daisyUI checkbox modals rendered by the widget and
 * opened by a `<label for="…">` in the app; until the widget has loaded, that
 * checkbox does not exist and the label click would do nothing.
 *
 * - Hovering/focusing/touching such a label starts the download early.
 * - Clicking it before the widget is ready waits for the widget, then opens
 *   the modal the label points at. Repeated clicks while waiting are merged
 *   into one activation, and opening never closes a modal that is already
 *   open. If the widget isn't ready within OPEN_TIMEOUT_MS of the first
 *   click, the activation is dropped rather than popping up later.
 */

// Pinned to an exact version with Subresource Integrity on the entry and, via
// the import map in index.html's <head>, on every chunk it imports. To upgrade:
// bump the version here and in the import map, and recompute every hash, e.g.
//   curl -s <url> | openssl dgst -sha384 -binary | openssl base64 -A
const WIDGET_SRC =
  'https://cdn.jsdelivr.net/npm/@ping-pub/widget@0.3.12/dist/widget.js';
const WIDGET_INTEGRITY =
  'sha384-49UblCaXZFzOs9dN9H4NfSdEqtlSLcu3Xox4gG09/sbpEbJMkuo9SMoDvT551otz';
const WIDGET_TAGS = [
  'ping-connect-wallet',
  'ping-tx-dialog',
  'ping-token-convert',
];
// Modal ids rendered by <ping-connect-wallet> and <ping-token-convert>.
// <ping-tx-dialog> uses the tx type as its id ("send", "delegate", …).
const WIDGET_MODAL_IDS = ['PingConnectWallet', 'PingTokenConvert'];
const OPEN_TIMEOUT_MS = 5000;

let loading: Promise<void> | undefined;
let failures = 0;

export function loadPingWidget(): Promise<void> {
  if (!loading) {
    // The browser remembers a module script URL that failed to load and
    // won't fetch it again, so a retry has to use a different URL.
    const src = failures ? `${WIDGET_SRC}?retry=${failures}` : WIDGET_SRC;
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = src;
      script.integrity = WIDGET_INTEGRITY;
      script.crossOrigin = 'anonymous';
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        failures += 1;
        loading = undefined; // allow a retry on the next attempt
        reject(new Error(`Failed to load ${src}`));
      };
      document.head.appendChild(script);
    }).then(() =>
      Promise.all(
        WIDGET_TAGS.map((tag) => customElements.whenDefined(tag))
      ).then(() => undefined)
    );
  }
  return loading;
}

function widgetModalId(target: EventTarget | null): string | undefined {
  const label = (target as Element | null)?.closest?.(
    'label[for]'
  ) as HTMLLabelElement | null;
  const id = label?.htmlFor;
  // The modal already exists (widget loaded, or an app-rendered modal such as QbtcTxDialog).
  if (!id || document.getElementById(id)) return undefined;
  if (WIDGET_MODAL_IDS.includes(id) || document.querySelector('ping-tx-dialog'))
    return id;
  return undefined;
}

// Activations waiting for the widget, by modal id.
const pendingOpens = new Set<string>();

function waitForElement(id: string, deadline: number): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const check = () => {
      const el = document.getElementById(id);
      if (el || performance.now() > deadline) resolve(el);
      else requestAnimationFrame(check);
    };
    check();
  });
}

function onIntent(e: Event) {
  if (widgetModalId(e.target)) loadPingWidget().catch(() => undefined);
}

// Do what activating the label would have done: focus the checkbox (which
// also lets the hover dropdown the label sits in close) and check it. Never
// uncheck it: the modal may already be open (e.g. a later native click).
function openModal(el: HTMLElement) {
  el.focus();
  if (!(el as HTMLInputElement).checked) el.click();
}

function openWhenReady(id: string) {
  if (pendingOpens.has(id)) return; // already waiting for this modal
  pendingOpens.add(id);
  // One deadline from the first click through download, registration of the
  // widget's tags and creation of the modal.
  const deadline = performance.now() + OPEN_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`#${id} not ready after ${OPEN_TIMEOUT_MS} ms`)),
      OPEN_TIMEOUT_MS
    );
  });
  Promise.race([
    loadPingWidget().then(() => waitForElement(id, deadline)),
    timedOut,
  ])
    .then((el) => {
      if (!el) throw new Error(`#${id} not ready after ${OPEN_TIMEOUT_MS} ms`);
      openModal(el);
    })
    .catch((err) => console.error('wallet widget unavailable:', err))
    .finally(() => {
      clearTimeout(timer);
      pendingOpens.delete(id);
    });
}

function onClick(e: MouseEvent) {
  const id = widgetModalId(e.target);
  if (!id) return;
  // Don't let the label activate (there is nothing to toggle yet). Other
  // click handlers on the label, e.g. `dialog.open(...)`, still run.
  e.preventDefault();
  openWhenReady(id);
}

let installed = false;

// Returns a function that removes the listeners again.
export function installPingWidgetLoader(): () => void {
  const uninstall = () => {
    document.removeEventListener('pointerover', onIntent, { capture: true });
    document.removeEventListener('focusin', onIntent, { capture: true });
    document.removeEventListener('touchstart', onIntent, { capture: true });
    document.removeEventListener('click', onClick, { capture: true });
    installed = false;
  };
  if (installed) return uninstall;
  installed = true;
  document.addEventListener('pointerover', onIntent, {
    capture: true,
    passive: true,
  });
  document.addEventListener('focusin', onIntent, { capture: true });
  document.addEventListener('touchstart', onIntent, {
    capture: true,
    passive: true,
  });
  document.addEventListener('click', onClick, { capture: true });
  return uninstall;
}
