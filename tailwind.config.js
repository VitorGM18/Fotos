/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        swipe: {
          bg: '#0B0D14',
          surface: '#171A24',
          purple: '#8B5CF6',
          blue: '#6366F1',
          keep: '#22C55E',
          delete: '#EF4444',
          white: '#FFFFFF',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        glowPurple: '0 10px 35px -5px rgba(139, 92, 246, 0.4)',
        glowGreen: '0 10px 30px -5px rgba(34, 197, 94, 0.45)',
        glowRed: '0 10px 30px -5px rgba(239, 68, 68, 0.45)',
        cardDark: '0 24px 60px -12px rgba(0, 0, 0, 0.7)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.94)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'pop-in': 'pop-in 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      },
    },
  },
  plugins: [],
};
