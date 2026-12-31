import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FALLBACK_ICON, iconBody, icons, isIconName } from './icon-set';

const src = fileURLToPath(new URL('..', import.meta.url));
const files = (readdirSync(src, { recursive: true }) as string[])
  .filter(
    (file) =>
      /\.(vue|ts)$/.test(file) && !/\.spec\.ts$|icon-set\.ts$/.test(file)
  )
  // Upstream values that no template renders.
  .filter((file) => !file.endsWith('useParamsStore.ts'))
  .map((file) => ({ file, code: readFileSync(`${src}/${file}`, 'utf8') }));

// icon="copy", :icon="open ? 'x' : 'list'", icon: 'hash'
function iconNames(code: string): string[] {
  const names = [
    ...code.matchAll(/(?<![:\w-])icon="([^"]+)"|\bicon: '([^']+)'/g),
  ].map((m) => m[1] || m[2]);
  [...code.matchAll(/:icon="([^"]+)"/g)].forEach((m) => {
    // The quoted results of an expression, not the strings it compares with.
    const results = m[1].replace(/[=!]==?\s*'[^']*'/g, '');
    names.push(...[...results.matchAll(/['`]([a-z-]+)['`]/g)].map((n) => n[1]));
  });
  return names;
}

describe('icons', () => {
  const used = files.flatMap(({ file, code }) =>
    iconNames(code).map((name) => ({ file, name }))
  );

  it('has every icon the app uses, including names from stores and routes', () => {
    expect(used.length).toBeGreaterThan(50);
    expect(used.filter(({ name }) => !isIconName(name))).toEqual([]);
  });

  it('bundles no unused icons', () => {
    const names = new Set(used.map(({ name }) => name).concat(FALLBACK_ICON));
    expect(Object.keys(icons).filter((name) => !names.has(name))).toEqual([]);
  });

  it('draws something for every icon and for unknown names', () => {
    Object.keys(icons).forEach((name) =>
      expect(iconBody(name)).toMatch(/^<path /)
    );
    expect(iconBody('mdi-chevron-right')).toBe(iconBody(FALLBACK_ICON));
  });

  it('is the only icon source', () => {
    const others = files.filter(({ code }) =>
      /@iconify|<VIcon|['"](mdi|zondicons)[:-]/.test(code)
    );
    expect(others.map(({ file }) => file)).toEqual([]);
  });
});
