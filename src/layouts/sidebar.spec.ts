import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HIDDEN_NAV, navHook } from './sidebar';

const read = (path: string) =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

describe('hidden sidebar parts', () => {
  it('names the menu items to hide and no others', () => {
    expect(navHook({ heading: 'Ecosystem' })).toBe('ecosystem');
    expect(navHook({ title: 'Favorite', children: [] })).toBe('favorite');
    expect(navHook({ title: 'All Blockchains', to: { path: '/' } })).toBe(
      'all-blockchains'
    );
    expect(
      navHook({
        title: 'QBTC',
        children: [{ title: 'module.staking', to: { path: '/qbtc/staking' } }],
      })
    ).toBe(undefined);
    expect(navHook({ title: 'QBTC', to: { path: '/qbtc' } })).toBe(undefined);
  });

  it('matches the titles used by the menu', () => {
    const menu = read('../stores/useBlockchain.ts');
    expect(menu).toContain("heading: 'Ecosystem'");
    expect(menu).toContain("title: 'Favorite'");
    expect(menu).toMatch(/title: 'All Blockchains',\s+to: \{ path: '\/' \}/);
  });

  it('hides every name in style-overrides.css', () => {
    const css = read('../style-overrides.css');
    HIDDEN_NAV.forEach((hook) => expect(css).toContain(`[data-nav='${hook}']`));
    expect(css).toMatch(/\{\s*display: none;\s*\}/);
  });

  it('sets the names in the layout', () => {
    const layout = read('./components/DefaultLayout.vue');
    expect(layout).toContain(':data-nav="navHook(item)"');
    expect(layout).toContain('data-nav="brand"');
    expect(layout).toContain('data-nav="tools-and-links"');
  });
});
