export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'], display: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'] },
      colors: {
        navy: { 50: '#EEF3FA', 100: '#D9E3F2', 200: '#B3C7E5', 300: '#7F9DCB', 400: '#4D74AE', 500: '#2E5489', 600: '#1F3F6E', 700: '#163056', 800: '#0F2342', 900: '#0B1F3A', 950: '#071428' },
        teal: { 50: '#E8F9F9', 100: '#C5F0F0', 200: '#92E1E1', 300: '#5ACFCF', 400: '#2EBBBB', 500: '#0FA3A3', 600: '#0B8585', 700: '#096868', 800: '#074F4F', 900: '#053A3A' },
      },
      boxShadow: { soft: '0 1px 2px rgba(11,31,58,.06), 0 8px 24px -8px rgba(11,31,58,.12)' },
      keyframes: {
        fadeUp: { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'none' } },
        slideIn: { '0%': { opacity: 0, transform: 'translateX(24px)' }, '100%': { opacity: 1, transform: 'none' } },
      },
      animation: { fadeUp: 'fadeUp .35s ease-out both', slideIn: 'slideIn .25s ease-out both' },
    },
  },
  plugins: [],
};
