const plugin = require('tailwindcss/plugin');
const daisyTheming = require('daisyui/src/theming/functions');
// The only place colors are defined. Charts read the same file
// (src/components/charts/apexChartConfig.ts).
const tokens = require('./src/theme/tokens.json');

// The app is dark only, so there is a single daisyUI theme.
const daisyTheme = {
  'color-scheme': 'dark',
  primary: tokens.accent,
  'primary-focus': tokens.main,
  'primary-content': tokens['on-accent'],
  secondary: tokens.muted,
  'secondary-content': tokens['on-accent'],
  accent: tokens.accent,
  'accent-content': tokens['on-accent'],
  neutral: tokens.hover,
  'neutral-focus': tokens.active,
  'neutral-content': tokens.main,
  'base-100': tokens.card,
  'base-200': tokens.raised,
  'base-300': tokens.hover,
  'base-content': tokens.main,
  info: tokens.info,
  'info-content': tokens['on-accent'],
  success: tokens.success,
  'success-content': tokens['on-accent'],
  warning: tokens.pending,
  'warning-content': tokens['on-accent'],
  error: tokens.error,
  'error-content': tokens['on-accent'],
  '--rounded-box': '1rem',
  '--rounded-btn': '0.5rem',
  '--rounded-badge': '9999px',
  '--btn-text-case': 'none',
  '--btn-focus-scale': '0.98',
  '--animation-btn': '0s',
};

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        page: tokens.page,
        card: tokens.card,
        raised: tokens.raised,
        hover: tokens.hover,
        active: tokens.active,
        notice: tokens.notice,
        field: tokens.field,
        main: tokens.main,
        muted: tokens.muted,
        secondary: tokens.muted,
        disabled: tokens.disabled,
        line: tokens.line,
        'line-accent': tokens['line-accent'],
        control: tokens.control,
        veto: tokens.veto,
        yes: tokens.success,
        no: tokens.error,
      },
      borderColor: { DEFAULT: tokens.line },
      fontFamily: {
        sans: ['Geist Variable', 'system-ui', 'sans-serif'],
        mono: ['Geist Mono Variable', 'ui-monospace', 'monospace'],
      },
      transitionTimingFunction: {
        fluid: 'cubic-bezier(0.32, 0.72, 0, 1)',
      },
    },
  },
  plugins: [
    require('daisyui'),
    // src/assets/vendor/ping-widget-*.css is loaded after our CSS (and again
    // when the widget runs) and sets its own `[data-theme=dark]` variables.
    // This selector is more specific, so our theme wins in any order.
    plugin(({ addBase }) => {
      addBase({
        'html:root[data-theme]': {
          ...daisyTheming.convertColorFormat(daisyTheme),
          ...Object.fromEntries(
            Object.entries(tokens).map(([name, value]) => [
              `--color-${name}`,
              value,
            ])
          ),
        },
      });
    }),
  ],
  daisyui: {
    themes: [{ dark: daisyTheme }],
    darkTheme: 'dark',
  },
};
