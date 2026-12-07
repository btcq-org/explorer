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
 *
 * The author can also write `class` attributes, and the app's stylesheet
 * (Tailwind/daisyUI) has utilities such as `fixed inset-0 z-50` that would
 * let content cover the page. Only the classes md-editor-v3 and highlight.js
 * generate for supported Markdown are kept.
 */

// Classes md-editor-v3 emits in its rendered HTML (before sanitizing).
const RENDERER_CLASSES = new Set([
  'code-block', // highlighted code wrapper
  'figure', // image wrapper
  'figcaption',
  'li-task', // task-list item
  'md-editor-alert', // `!!! note …` blocks
  'md-editor-alert-title',
  'md-editor-mermaid',
  'md-editor-mermaid-error',
  'md-editor-katex-inline',
  'md-editor-katex-block',
]);

const RENDERER_CLASS_PATTERNS = [
  // `!!! note …` alert types
  /^md-editor-alert-(abstract|attention|bug|caution|danger|error|example|failure|hint|info|note|question|quote|success|tip|warning)$/,
  // fenced code language (marked), also used by highlight.js for sub-languages
  /^language-[\w+#.-]+$/,
  // highlight.js token classes
  /^hljs(-[\w-]+)?$/,
  // highlight.js scope suffixes, e.g. "hljs-title function_" or "class_ inherited__"
  /^[a-z]+_+$/,
];

export function isAllowedClass(name: string): boolean {
  return RENDERER_CLASSES.has(name) || RENDERER_CLASS_PATTERNS.some((re) => re.test(name));
}

const purifier = DOMPurify();

purifier.addHook('uponSanitizeAttribute', (_node, data) => {
  if (data.attrName !== 'class') return;
  const kept = data.attrValue.split(/\s+/).filter((name) => name && isAllowedClass(name));
  if (kept.length) data.attrValue = kept.join(' ');
  else data.keepAttr = false;
});

export function sanitizeHtml(html: string): string {
  return purifier.sanitize(html, {
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'],
    FORBID_ATTR: ['style'],
  });
}
