/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#050A14',
          900: '#070D19',
          850: '#0B1424',
          800: '#0F1A2E',
          700: '#16243D',
          600: '#1E2F4D',
        },
        electric: {
          400: '#38BDF8',
          500: '#06B6D4',
          600: '#2563EB',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 8px 30px -12px rgba(0, 0, 0, 0.55)',
      },
    },
  },
  plugins: [],
};
