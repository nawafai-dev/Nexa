/** @type {import('tailwindcss').Config} */
module.exports = {
  mode: 'jit',
  darkMode: 'class',
  content: [
    './pages/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    'node_modules/daisyui/dist/**/*.js',
    'node_modules/react-daisyui/dist/**/*.js',
  ],
  daisyui: {
    themes: [
      {
        nexa: {
          primary: '#3146F5',
          'primary-focus': '#2436D8',
          secondary: '#102A56',
          accent: '#00CFE8',
          neutral: '#102A56',
          'base-100': '#FFFFFF',
          'base-200': '#F5F7FC',
          'base-300': '#DCE3F0',
          info: '#3146F5',
          success: '#008A9A',
          warning: '#C88719',
          error: '#D6455D',
        },
      },
      'black',
    ],
  },
  plugins: [require('@tailwindcss/typography'), require('daisyui')],
};
