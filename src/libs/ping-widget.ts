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
 *   the modal the label points at.
 */

const WIDGET_SRC =
  'https://cdn.jsdelivr.net/npm/@ping-pub/widget@latest/dist/widget.min.js';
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

function waitForElement(id: string): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const deadline = performance.now() + OPEN_TIMEOUT_MS;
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

function onClick(e: MouseEvent) {
  const id = widgetModalId(e.target);
  if (!id) return;
  // Don't let the label activate (there is nothing to toggle yet). Other
  // click handlers on the label, e.g. `dialog.open(...)`, still run.
  e.preventDefault();
  loadPingWidget()
    .then(() => waitForElement(id))
    // Do what activating the label would have done: focus the checkbox (which
    // also lets the hover dropdown the label sits in close) and toggle it.
    .then((el) => {
      el?.focus();
      el?.click();
    })
    .catch((err) => console.error('wallet widget unavailable:', err));
}

let installed = false;

export function installPingWidgetLoader() {
  if (installed) return;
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
}
