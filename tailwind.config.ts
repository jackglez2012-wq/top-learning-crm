import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './hooks/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Aliases del contrato: se conservan los nombres, cambian los valores.
        ink: {
          DEFAULT: '#17212B',
          soft: '#334155',
          muted: '#64748B',
        },
        accent: {
          DEFAULT: '#0866FF',
          soft: '#EFF6FF',
          border: '#BFDBFE',
          deep: '#0052CC',
        },
        bone: '#F8FAFC',
        deep: '#0052CC',
        navy: '#14233C',
        line: '#E2E8F0',
        cherry: {
          DEFAULT: '#D92D40',
          soft: '#FEF3F2',
          border: '#FECDCA',
        },
        // Se reescalan las paletas que usan otros módulos para que todo el
        // producto comparta el mismo gris/frío y el mismo rojo de error.
        neutral: {
          50: '#F8FAFC',
          100: '#F8FAFC',
          200: '#E2E8F0',
          300: '#CBD5E1',
          400: '#94A3B8',
          500: '#64748B',
          600: '#475569',
          700: '#334155',
          800: '#1E293B',
          900: '#14233C',
          950: '#0F172A',
        },
        blue: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          500: '#0866FF',
          600: '#0866FF',
          700: '#0052CC',
          800: '#003E99',
        },
        red: {
          50: '#FEF3F2',
          100: '#FEE4E2',
          200: '#FECDCA',
          500: '#D92D40',
          600: '#B42318',
          700: '#B42318',
          800: '#912018',
          900: '#7A271A',
        },
        green: {
          50: '#ECFDF3',
          100: '#D1FADF',
          200: '#ABEFC6',
          500: '#12B76A',
          600: '#039855',
          700: '#027A48',
        },
      },
      fontFamily: {
        sans: [
          'var(--font-inter)',
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      borderRadius: {
        lg: '8px',
        xl: '10px',
        '2xl': '12px',
      },
      boxShadow: {
        card: '0 1px 2px 0 rgba(20, 35, 60, 0.05)',
        panel: '0 8px 24px -12px rgba(20, 35, 60, 0.16)',
      },
      transitionDuration: {
        DEFAULT: '150ms',
      },
    },
  },
  plugins: [],
}

export default config
