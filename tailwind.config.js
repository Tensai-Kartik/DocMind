/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        docmind: {
          bg: '#F8F4EC',
          surface: '#FCFAF6',
          card: '#FFFFFF',
          border: '#E8E2D5',
          text: '#171717',
          muted: '#736E65',
          orange: '#E87516',
          'orange-hover': '#D36710',
          'orange-light': '#FDF3EA',
          green: '#2E7D32',
          'green-light': '#E8F5E9',
          dark: {
            bg: '#141413',
            surface: '#1C1B1A',
            card: '#242321',
            border: '#33312E',
            text: '#F5F3EF',
            muted: '#A39E93'
          }
        }
      },
      fontFamily: {
        heading: ['Space Grotesk', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
