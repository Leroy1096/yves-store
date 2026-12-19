/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#0A1A3F', 800: '#13254F', 700: '#24365F', 600: '#3D4A66', 500: '#56627C', 400: '#8790A5', 300: '#B4BBCB' },
        ivory: { DEFAULT: '#F6F7FA', 100: '#FBFBFD', 200: '#ECEFF5', 300: '#DCE1EB' },
        gold: { DEFAULT: '#EE6A10', light: '#FDB52B', dark: '#C2470A' },
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['Manrope', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      letterSpacing: { widest2: '0.32em' },
      keyframes: {
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        shimmer: { from: { backgroundPosition: '-200% 0' }, to: { backgroundPosition: '200% 0' } },
      },
      animation: { marquee: 'marquee 40s linear infinite', shimmer: 'shimmer 1.6s linear infinite' },
    },
  },
  plugins: [],
}
