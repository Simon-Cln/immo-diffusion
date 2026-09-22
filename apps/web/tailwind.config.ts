import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "rgb(var(--ink-rgb) / <alpha-value>)",
        paper: "rgb(var(--plaster-rgb) / <alpha-value>)",
        plaster: "rgb(var(--plaster-rgb) / <alpha-value>)",
        survey: "rgb(var(--survey-blue-rgb) / <alpha-value>)",
        mask: "rgb(var(--mask-rgb) / <alpha-value>)",
        mineral: "rgb(var(--mineral-rgb) / <alpha-value>)",
        cream: "rgb(var(--warm-neutral-rgb) / <alpha-value>)",
        terra: "rgb(var(--mask-rgb) / <alpha-value>)",
        olive: "rgb(var(--mask-rgb) / <alpha-value>)",
        stone: "rgb(var(--text-muted-rgb) / <alpha-value>)",
        "blue-deep": "rgb(var(--ink-rgb) / <alpha-value>)",
        "blue-medium": "rgb(var(--mask-rgb) / <alpha-value>)",
        "blue-soft": "rgb(var(--survey-blue-rgb) / <alpha-value>)",
        "surface-blue": "rgb(var(--survey-blue-rgb) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["Figtree Variable", "Figtree", "Arial", "sans-serif"],
        display: ["Figtree Variable", "Figtree", "Arial", "sans-serif"],
      },
      boxShadow: {
        card: "var(--shadow-soft)",
      },
    },
  },
  plugins: [],
} satisfies Config;
