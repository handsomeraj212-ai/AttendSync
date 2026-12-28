export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          purple: '#7849EB',
          dark: '#322050',
          light: '#F2EDFC',
          mint: '#2DC49A',
          bg: '#F5F5F9',
          ink: '#211C39',
          muted: '#858197',
        },
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        soft: '0 6px 24px rgba(50, 32, 80, 0.05)',
        glow: '0 8px 20px rgba(120, 73, 235, 0.22)',
      },
    },
  },
  plugins: [],
}
