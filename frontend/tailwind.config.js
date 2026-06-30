/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        cream: 'var(--color-cream)',
        brand: {
          teal: 'var(--color-teal)',
          tealLight: 'var(--color-teal-light)',
          tealDark: 'var(--color-teal-dark)',
        },
        pastel: {
          mint:     'var(--color-pastel-mint)',
          peach:    'var(--color-pastel-peach)',
          lavender: 'var(--color-pastel-lavender)',
          sky:      'var(--color-pastel-sky)',
          amber:    'var(--color-pastel-amber)',
          rose:     'var(--color-pastel-rose)',
        },
        ink: {
          DEFAULT:   'var(--color-ink)',
          secondary: 'var(--color-ink-secondary)',
          muted:     'var(--color-ink-muted)',
        },
        border: 'var(--color-border)',
      },
      fontFamily: {
        display: ['"DM Serif Display"', 'serif'],
        sans:    ['"Plus Jakarta Sans"', 'sans-serif'],
      },
      boxShadow: {
        card:       'var(--shadow-card)',
        'card-hover': 'var(--shadow-card-hover)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
      backgroundColor: {
        white: 'var(--color-surface)',
      },
    },
  },
  plugins: [],
}
