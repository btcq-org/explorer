/**
 * daisyUI modals and dropdowns are opened by a <label>, which the keyboard
 * can't activate. Labels marked `role="button" tabindex="0"` get what a real
 * button has: Enter and Space click them.
 */
export function installLabelButtons() {
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || (e.key !== 'Enter' && e.key !== ' '))
      return;
    const el = e.target;
    if (!(el instanceof HTMLElement) || !el.matches('label[role="button"]'))
      return;
    e.preventDefault();
    if (!el.classList.contains('btn-disabled')) el.click();
  });
}
