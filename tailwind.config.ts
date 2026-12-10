import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f0f4f9',
          100: '#dce5f2',
          200: '#b9cbe5',
          300: '#8da9d4',
          400: '#5d81bf',
          500: '#3b61a6',
          600: '#2a4a8a',
          700: '#223c70',
          800: '#1b315d',
          900: '#0f2042',
          950: '#09142b',
        },
        accent: {
          50: '#fff7ed',
          100: '#ffedd5',
          200: '#fed7aa',
          300: '#fdba74',
          400: '#fb923c',
          500: '#f97316',
          600: '#ea580c',
          700: '#c2410c',
          800: '#9a3412',
          900: '#7c2d12',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(15, 32, 66, 0.06), 0 1px 2px -1px rgba(15, 32, 66, 0.04)',
        'card-hover': '0 10px 25px -5px rgba(15, 32, 66, 0.08), 0 4px 10px -6px rgba(15, 32, 66, 0.04)',
      },
    },
  },
  plugins: [],
};

export default config;
