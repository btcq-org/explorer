import DOMPurify from 'dompurify';

/**
 * Sanitizer for HTML produced from untrusted Markdown (proposal summaries,
 * tx message fields, external descriptions).
 *
 * md-editor-v3 renders Markdown with `marked` (raw HTML allowed) and writes
 * the result via `innerHTML`; its default `sanitize` is the identity
 * function. Every `<MdEditor>` that renders chain or third-party data must
 * pass this function as its `sanitize` prop.
 *
 * DOMPurify strips scripts, event-handler attributes and `javascript:` URLs.
 * Forms, inputs and <style> are also removed so injected content can't
 * render fake input fields or restyle the page around the wallet dialogs.
 */
export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'],
    FORBID_ATTR: ['style'],
  });
}
