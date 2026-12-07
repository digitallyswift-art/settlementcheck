/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#0B1F3A',
          2:       '#1A2F4E',
        },
        paper: {
          DEFAULT: '#F7F4EE',
          2:       '#EFEAE0',
        },
        card:    '#FFFFFF',
        rule: {
          DEFAULT: '#E2DCCE',
          strong:  '#C9C0AC',
        },
        muted: {
          DEFAULT: '#525D70',
          2:       '#525D70',
        },
        coral: {
          DEFAULT: '#D9603B',
          btn:     '#C24D29',
          hover:   '#A83E1E',
          ink:     '#A64120',
          onDark:  '#F08A68',
        },
        amber: {
          DEFAULT: '#B5802A',
          tint:    '#F4ECD7',
        },
        crimson: {
          DEFAULT: '#A8341F',
          tint:    '#F4E1DC',
        },
        info: {
          DEFAULT: '#2F4F7A',
          tint:    '#E2EAF3',
        },
      },
      fontFamily: {
        serif: ['var(--font-serif)', '"Source Serif 4"', '"Source Serif Pro"', 'Georgia', 'serif'],
        sans:  ['var(--font-sans)', 'Inter', '-apple-system', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        mono:  ['var(--font-mono)', '"JetBrains Mono"', 'ui-monospace', '"SF Mono"', 'Menlo', 'monospace'],
      },
      spacing: {
        section:    '96px',
        sectionSm:  '64px',
        container:  '1200px',
        gutter:     '32px',
      },
      borderRadius: {
        xs:   '4px',
        sm:   '6px',
        md:   '10px',
        lg:   '14px',
        pill: '999px',
      },
      maxWidth: {
        container: '1200px',
      },
      letterSpacing: {
        eyebrow: '0.08em',
      },
      lineHeight: {
        h1:   '1.06',
        h2:   '1.12',
        h3:   '1.24',
        body: '1.58',
        faq:  '1.62',
      },
      fontSize: {
        body:      ['var(--text-body)', { lineHeight: '1.58' }],
        'body-sm': ['var(--text-body-sm)', { lineHeight: '1.5' }],
        stat:      ['34px', { lineHeight: '1', letterSpacing: '-0.02em', fontWeight: '600' }],
      },
    },
  },
  plugins: [],
}
