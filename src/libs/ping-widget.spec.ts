// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const TAGS = ['ping-connect-wallet', 'ping-tx-dialog', 'ping-token-convert'];
const OPEN_TIMEOUT_MS = 5000;

// Controllable custom element registry: whenDefined() resolves when the test "registers" a tag.
function fakeRegistry() {
  const waiters = new Map<string, () => void>();
  const promises = new Map<string, Promise<void>>();
  for (const tag of TAGS) promises.set(tag, new Promise<void>((r) => waiters.set(tag, r)));
  return {
    whenDefined: (tag: string) => promises.get(tag)!,
    define: (tag: string) => waiters.get(tag)!(),
  };
}

describe('ping widget loader opens the requested wallet modal', () => {
  let uninstall: () => void;
  let registry: ReturnType<typeof fakeRegistry>;
  let scripts: HTMLScriptElement[];
  let label: HTMLLabelElement;
  let errors: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'performance'] });
    vi.resetModules();
    registry = fakeRegistry();
    vi.stubGlobal('customElements', registry);
    errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    document.head.innerHTML = '';
    document.body.innerHTML = '<label for="PingConnectWallet">Connect Wallet</label>';
    label = document.querySelector('label')!;
    scripts = [];
    const append = document.head.appendChild.bind(document.head);
    vi.spyOn(document.head, 'appendChild').mockImplementation((node: any) => {
      if (node instanceof HTMLScriptElement) scripts.push(node);
      return append(node);
    });
    const { installPingWidgetLoader } = await import('./ping-widget');
    uninstall = installPingWidgetLoader();
  });
  afterEach(() => {
    uninstall();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // The widget finishes downloading after `delay` ms, registers its tags, then renders its modal.
  async function widgetArrives(delay: number, tags = TAGS) {
    await vi.advanceTimersByTimeAsync(delay);
    scripts[0].onload!(new Event('load'));
    tags.forEach((t) => registry.define(t));
    await vi.advanceTimersByTimeAsync(50);
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.id = 'PingConnectWallet';
    document.body.appendChild(toggle);
    await vi.advanceTimersByTimeAsync(50);
    return toggle;
  }

  it('one click before the download finishes opens the modal', async () => {
    label.click();
    const toggle = await widgetArrives(1000);

    expect(scripts).toHaveLength(1);
    expect(toggle.checked).toBe(true);
  });

  it('two rapid clicks download once and leave the modal open', async () => {
    label.click();
    label.click();
    const toggle = await widgetArrives(1000);

    expect(scripts).toHaveLength(1);
    expect(toggle.checked).toBe(true);
  });

  it('a click after the modal is open does not close it', async () => {
    label.click();
    const toggle = await widgetArrives(1000);
    expect(toggle.checked).toBe(true);

    label.click(); // the modal exists now: plain label behaviour, no extra toggle from the loader
    await vi.advanceTimersByTimeAsync(50);
    expect(scripts).toHaveLength(1);
  });

  it('drops the activation if the widget never finishes registering in time', async () => {
    label.click();
    const toggle = await widgetArrives(1000, TAGS.slice(0, 2)); // ping-token-convert never registers

    await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS);
    expect(toggle.checked).toBe(false);
    expect(errors).toHaveBeenCalled();

    // Registration completing much later must not pop the modal open unasked.
    registry.define(TAGS[2]);
    await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS);
    expect(toggle.checked).toBe(false);
  });

  it('bounds the wait from the first click, not from when registration finishes', async () => {
    label.click();
    await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS - 100);
    // The widget arrives just before the deadline, but its modal only after it.
    scripts[0].onload!(new Event('load'));
    TAGS.forEach((t) => registry.define(t));
    await vi.advanceTimersByTimeAsync(200);
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.id = 'PingConnectWallet';
    document.body.appendChild(toggle);
    await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS);

    expect(toggle.checked).toBe(false);
  });
});
