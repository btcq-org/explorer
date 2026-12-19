// createI18n options for the app, kept free of Vite-only APIs
// (import.meta.glob) and browser globals so they can be unit-tested in Node.
export const FALLBACK_LOCALE = 'en';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LocaleMessages = Record<string, any>;

export function buildI18nOptions(
  messages: LocaleMessages,
  locale?: string | null
) {
  return {
    // Composition API mode. Legacy API mode is deprecated in vue-i18n v11
    // and removed in v12.
    legacy: false as const,
    locale: locale || FALLBACK_LOCALE,
    fallbackLocale: FALLBACK_LOCALE,
    messages,
  };
}
