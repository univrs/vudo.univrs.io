import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        'vudo-glow': '#7D6530',
        'vudo-dark': "#F8F7F2",
        'vudo-surface': "#F8F7F2",
        'mycelium': '#7D6530',
        'veve-gold': '#7D6530',
      },
      fontFamily: {
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
        display: ['"Cormorant Garamond"', "Georgia", "serif"],
        body: ["Inter", "system-ui", "sans-serif"],
        serif: ["Inter", "system-ui", "sans-serif"],
      },
      screens: {
        'xs': '375px',
      },
    },
  },
  plugins: [],
} satisfies Config;
