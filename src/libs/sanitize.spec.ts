// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import MdEditor from 'md-editor-v3';
import { isAllowedClass, sanitizeHtml } from './sanitize';

// Stand-in for highlight.js 11 (md-editor-v3 loads the real one from a CDN):
// emits the same markup shape, including scope suffix classes like `function_`.
const fakeHljs = {
  getLanguage: (lang: string) => (lang === 'js' ? {} : undefined),
  highlight: () => ({
    value:
      '<span class="hljs-keyword">function</span> <span class="hljs-title function_">add</span>(<span class="hljs-params">a</span>) {}',
  }),
  highlightAuto: (code: string) => ({ value: code }),
};

beforeAll(() => {
  MdEditor.config({ editorExtensions: { highlight: { instance: fakeHljs } } } as any);
});

// Renders Markdown the way the explorer does (previewOnly, sanitize prop).
async function render(markdown: string): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  createApp({
    render: () => h(MdEditor, { modelValue: markdown, previewOnly: true, sanitize: sanitizeHtml }),
  }).mount(host);
  await nextTick();
  await new Promise((r) => setTimeout(r, 10));
  return host;
}

const POSITIONING = ['fixed', 'absolute', 'inset-0', 'z-50', 'top-0', 'left-0', 'w-screen', 'h-screen', 'modal', 'modal-open'];

describe('sanitizeHtml for untrusted Markdown', () => {
  it('drops author classes that could position content over the page', async () => {
    const root = await render(
      [
        '<div class="fixed inset-0 z-50 w-screen h-screen bg-base-100">Connect your wallet</div>',
        '<a href="https://example.com" class="absolute top-0 left-0 btn">Claim</a>',
        '<span class="modal modal-open">x</span>',
      ].join('\n\n')
    );
    const preview = root.querySelector('.md-editor-preview')!;
    expect(preview.textContent).toContain('Connect your wallet');
    for (const cls of POSITIONING) {
      expect(preview.querySelector(`.${cls}`), cls).toBeNull();
    }
    expect(preview.querySelector('a[href="https://example.com"]')!.hasAttribute('class')).toBe(false);
  });

  it('keeps the formatting md-editor renders for supported Markdown', async () => {
    const root = await render(
      [
        '# Upgrade proposal',
        'Some *emphasis*, **strong** text and a [link](https://example.com/spec).',
        '- [x] done',
        '```js',
        'function add(a) {}',
        '```',
        '!!! note Heads up',
        'Read carefully.',
        '!!!',
      ].join('\n')
    );
    const preview = root.querySelector('.md-editor-preview')!;

    expect(preview.querySelector('h1')!.textContent).toBe('Upgrade proposal');
    expect(preview.querySelector('em')!.textContent).toBe('emphasis');
    expect(preview.querySelector('strong')!.textContent).toBe('strong');
    expect(preview.querySelector('a[href="https://example.com/spec"]')!.textContent).toBe('link');
    expect(preview.querySelector('li.li-task')).not.toBeNull();

    const code = preview.querySelector('pre code.language-js')!;
    expect(code).not.toBeNull();
    expect(code.querySelector('.code-block')).not.toBeNull();
    expect(code.querySelector('.hljs-keyword')!.textContent).toBe('function');
    expect(code.querySelector('.hljs-title.function_')!.textContent).toBe('add');

    expect(preview.querySelector('.md-editor-alert.md-editor-alert-note .md-editor-alert-title')!.textContent).toBe(
      'Heads up'
    );
  });

  it('filters a mixed class list token by token', () => {
    const html = sanitizeHtml('<pre><code class="language-ts fixed hljs">x</code></pre><p class="z-50">y</p>');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.querySelector('code')!.className).toBe('language-ts hljs');
    expect(doc.querySelector('p')!.hasAttribute('class')).toBe(false);
  });

  it('still strips scripts, handlers, inline styles and form controls', () => {
    const html = sanitizeHtml(
      '<img src="x" onerror="alert(1)"><script>alert(2)</script><p style="position:fixed">a</p><form><input name="seed"></form>'
    );
    expect(html).not.toMatch(/onerror|<script|style=|<form|<input/);
  });

  it('allowlist rejects stylesheet utilities', () => {
    for (const cls of POSITIONING) expect(isAllowedClass(cls), cls).toBe(false);
    for (const cls of ['hljs-string', 'function_', 'language-rust', 'code-block', 'md-editor-alert-warning'])
      expect(isAllowedClass(cls), cls).toBe(true);
  });
});
