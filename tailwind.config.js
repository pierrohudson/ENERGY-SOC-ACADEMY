/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Manrope', "'Segoe UI'", 'system-ui', 'sans-serif'],
      },
      colors: {
        accent: { DEFAULT: '#0aa3c2', deep: '#067a94' },
        ink: '#0d1c2e',
      },
    },
  },
  plugins: [],
}
