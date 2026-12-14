/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        veyron: {
          canvas: '#F5F8FC',
          surface: '#FFFFFF',
          raised: '#EFF4FB',
          elevated: '#E3ECF8',
          line: '#D9E2EF',
          edge: '#B9C8DF',
          brand: '#164CC4',
          deep: '#103897',
          ink: '#0C2144',
          secondary: '#405472',
          muted: '#586C86',
        },
      },
      fontFamily: {
        sans: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        grotesk: ['"Inter"', '"Segoe UI"', 'sans-serif'],
        display: ['"Inter"', '"Segoe UI"', 'sans-serif'],
        mono: ['Consolas', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: {
        control: '8px',
        card: '12px',
        panel: '16px',
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.23, 1, 0.32, 1)',
        'ease-out-strong': 'cubic-bezier(0.23, 1, 0.32, 1)',
        'ease-in-out-strong': 'cubic-bezier(0.77, 0, 0.175, 1)',
        drawer: 'cubic-bezier(0.32, 0.72, 0, 1)',
      },
    },
  },
  plugins: [],
};
