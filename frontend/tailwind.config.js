/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#0f766e",
          dark: "#115e59",
          wash: "#ccfbf1",
        },
        ink: {
          DEFAULT: "#1e293b",
          soft: "#64748b",
        },
      },
    },
  },
  plugins: [],
};