const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
const scale = (name) => Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((k) => [k, v(`${name}-${k}`)]));

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './features/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-premium)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Ranglar CSS o'zgaruvchilaridan olinadi: foydalanuvchi WebApp'ida brend
        // oltin rangi (standart), panellarda (.panel-root) yashil + slate,
        // "Tungi" rejimda esa qorong'i qiymatlar. Qiymatlar app/globals.css'da.
        canvas: v('canvas'),
        line: v('line'),
        surface: v('surface'),
        positive: { 50: '#ecfdf7', 100: '#d1fae9', 600: '#0f766e', 700: '#115e59' },
        primary: scale('primary'),
        ink: scale('ink'),
      },
      boxShadow: {
        premium: '0 1px 2px rgba(15,14,11,0.04), 0 20px 45px -12px rgba(15,14,11,0.18)',
        'premium-lg': '0 2px 4px rgba(15,14,11,0.05), 0 32px 70px -16px rgba(15,14,11,0.22)',
        'premium-inset': 'inset 0 1px 0 rgba(255,255,255,0.6)',
        glow: '0 0 0 1px rgba(245,184,0,0.16), 0 18px 40px -10px rgba(245,184,0,0.35)',
        'glow-lg': '0 0 0 1px rgba(245,184,0,0.18), 0 28px 60px -12px rgba(245,184,0,0.4)',
      },
      backgroundImage: {
        'gold-gradient': 'linear-gradient(135deg, #ffd94d 0%, #f5b800 55%, #d18f00 100%)',
        'ink-gradient': 'linear-gradient(160deg, #201f1c 0%, #0d0c0a 100%)',
        'sheen': 'linear-gradient(115deg, transparent 20%, rgba(255,255,255,0.5) 40%, transparent 60%)',
      },
      borderRadius: {
        '4xl': '2rem',
        '5xl': '2.5rem',
      },
      keyframes: {
        'panel-in': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        shimmer: 'shimmer 2.4s linear infinite',
        // "backwards": animatsiya tugagach transform qolmaydi — aks holda ichidagi
        // position:fixed modallar sahifa o'rniga shu blokka nisbatan joylashib qolardi.
        'panel-in': 'panel-in 220ms cubic-bezier(0.22, 1, 0.36, 1) backwards',
      },
    },
  },
  plugins: [],
};
