// Regression tests for the vue-i18n setup (vue-i18n v11, Composition API mode).
// Run with: yarn test   (Node >= 22.18, which strips TypeScript types natively)
//
// These tests exercise the app's real createI18n options and locale files
// with vue-i18n's full build (message compiler included). The production
// build precompiles the same messages with @intlify/unplugin-vue-i18n.

import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createI18n } from 'vue-i18n';
import {
  buildI18nOptions,
  FALLBACK_LOCALE,
} from '../src/plugins/i18n/options.ts';

const LOCALES_DIR = 'src/plugins/i18n/locales';
const SRC_DIR = 'src';

const messages = Object.fromEntries(
  readdirSync(LOCALES_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => [
      f.slice(0, -5),
      JSON.parse(readFileSync(join(LOCALES_DIR, f), 'utf8')),
    ])
);

const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === 'object' ? flatten(v, key) : [[key, v]];
  });
const flat = Object.fromEntries(
  Object.entries(messages).map(([l, m]) => [l, Object.fromEntries(flatten(m))])
);
const en = flat[FALLBACK_LOCALE];

const sourceFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? sourceFiles(join(dir, e.name))
      : /\.(vue|ts)$/.test(e.name)
        ? [join(dir, e.name)]
        : []
  );
const sources = sourceFiles(SRC_DIR).map((f) => [f, readFileSync(f, 'utf8')]);
const staticKeys = [
  ...new Set(
    sources.flatMap(([, s]) =>
      [...s.matchAll(/\$t\(\s*'([a-z0-9_]+(?:\.[a-z0-9_]+)+)'\s*\)/gi)].map(
        (m) => m[1]
      )
    )
  ),
];

// Capture vue-i18n warnings (compile errors, missing keys) per test.
let warnings;
let originalWarn;
beforeEach(() => {
  warnings = [];
  originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
});
afterEach(() => {
  console.warn = originalWarn;
});

const makeI18n = (locale, extra = {}) =>
  createI18n({
    ...buildI18nOptions(structuredClone(messages), locale),
    ...extra,
  });

describe('locale files', () => {
  test('fallback locale exists and all locales are valid JSON objects', () => {
    assert.ok(en, `missing ${FALLBACK_LOCALE}.json`);
    assert.deepEqual(Object.keys(flat).sort(), [
      'de',
      'en',
      'es',
      'id',
      'ja',
      'ko',
      'zh',
    ]);
  });

  test('every static $t() key used in src/ exists in the fallback locale', () => {
    assert.ok(
      staticKeys.length > 100,
      `only found ${staticKeys.length} keys; scanner broken?`
    );
    const missing = staticKeys.filter((k) => !(k in en));
    assert.deepEqual(
      missing,
      [],
      `keys used in code but missing from ${FALLBACK_LOCALE}.json`
    );
  });

  test('keys that exist only in non-fallback locales are not used in code', () => {
    const orphans = Object.entries(flat).flatMap(([l, m]) =>
      l === FALLBACK_LOCALE ? [] : Object.keys(m).filter((k) => !(k in en))
    );
    const used = orphans.filter((k) => staticKeys.includes(k));
    assert.deepEqual(
      used,
      [],
      'these keys would render as raw keys in the fallback locale'
    );
  });

  test('messages are plain strings without HTML (mirrors unplugin-vue-i18n strictMessage)', () => {
    for (const [l, m] of Object.entries(flat)) {
      for (const [k, v] of Object.entries(m)) {
        assert.equal(typeof v, 'string', `${l}:${k} is not a string`);
        assert.doesNotMatch(v, /<[a-z/!]/i, `${l}:${k} contains HTML`);
      }
    }
  });

  test('no APIs or syntax removed in vue-i18n v10/v11 are used', () => {
    for (const [f, s] of sources) {
      assert.doesNotMatch(
        s,
        /\$tc\(|[^\w$.]tc\(/,
        `${f}: tc/$tc were removed in v11`
      );
      assert.doesNotMatch(
        s,
        /\sv-t[\s=.:]/,
        `${f}: v-t directive is deprecated in v11`
      );
      assert.doesNotMatch(
        s,
        /allowComposition/,
        `${f}: allowComposition was removed in v10`
      );
    }
    for (const [l, m] of Object.entries(flat)) {
      for (const [k, v] of Object.entries(m))
        assert.doesNotMatch(
          v,
          /%\{/,
          `${l}:${k}: modulo % syntax was removed in v10`
        );
    }
  });
});

describe('app i18n instance (vue-i18n v11)', () => {
  test('uses Composition API mode, en default and en fallback', () => {
    const i18n = makeI18n(null);
    assert.equal(i18n.mode, 'composition');
    assert.equal(i18n.global.locale.value, 'en');
    assert.equal(i18n.global.fallbackLocale.value, 'en');
  });

  test('restores the persisted locale', () => {
    assert.equal(makeI18n('zh').global.locale.value, 'zh');
  });

  test('translates and switches locale reactively', () => {
    const { global } = makeI18n('en');
    assert.equal(global.t('module.blocks'), 'Blocks');
    global.locale.value = 'zh';
    assert.equal(global.t('module.blocks'), '区块和交易');
    global.locale.value = 'id';
    assert.equal(global.t('module.blocks'), flat.id['module.blocks']);
  });

  test('falls back to en for keys missing in a locale', () => {
    const missingInZh = Object.keys(en).filter((k) => !(k in flat.zh));
    const missingInId = Object.keys(en).filter((k) => !(k in flat.id));
    assert.ok(
      missingInZh.length > 0 && missingInId.length > 0,
      'fixture expects incomplete zh/id locales'
    );
    const { global } = makeI18n('zh', { fallbackWarn: false });
    for (const k of missingInZh) assert.equal(global.t(k), en[k], k);
    global.locale.value = 'id';
    for (const k of missingInId) assert.equal(global.t(k), en[k], k);
  });

  test('returns the key for unknown keys', () => {
    const { global } = makeI18n('en', {
      missingWarn: false,
      fallbackWarn: false,
    });
    assert.equal(global.t('no.such.key'), 'no.such.key');
  });

  test('every message in every locale compiles and renders its source text without warnings', () => {
    for (const [locale, m] of Object.entries(flat)) {
      const { global } = makeI18n(locale);
      for (const [k, v] of Object.entries(m))
        assert.equal(global.t(k), v, `${locale}:${k}`);
    }
    assert.deepEqual(warnings, []);
  });

  test('interpolation (named and list)', () => {
    const { global } = makeI18n('en');
    global.mergeLocaleMessage('en', {
      t: { named: 'Hello {name}', list: '{0} of {1}' },
    });
    assert.equal(global.t('t.named', { name: 'qBTC' }), 'Hello qBTC');
    assert.equal(global.t('t.list', ['1', '5']), '1 of 5');
  });

  test('pluralization', () => {
    const { global } = makeI18n('en');
    global.mergeLocaleMessage('en', {
      t: { blocks: 'no blocks | one block | {n} blocks' },
    });
    assert.equal(global.t('t.blocks', 0), 'no blocks');
    assert.equal(global.t('t.blocks', 1), 'one block');
    assert.equal(global.t('t.blocks', 5), '5 blocks');
  });

  test('date and number formatting', () => {
    const { global } = makeI18n('en', {
      datetimeFormats: {
        en: {
          short: {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            timeZone: 'UTC',
          },
        },
      },
      numberFormats: {
        en: { decimal: { style: 'decimal', maximumFractionDigits: 2 } },
      },
    });
    assert.equal(
      global.d(new Date(Date.UTC(2024, 0, 2)), 'short'),
      'Jan 2, 2024'
    );
    assert.equal(global.n(1234.567, 'decimal'), '1,234.57');
  });
});
