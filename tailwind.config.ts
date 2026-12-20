import type { Config } from "tailwindcss";

export default {
    content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
    theme: {
        extend: {
            colors: {
                // Status and category hues tuned for ivory
                red: { 400: "rgb(var(--nx-err-rgb) / <alpha-value>)", 500: "rgb(var(--nx-err-rgb) / <alpha-value>)" },
                green: { 400: "rgb(var(--nx-ok-rgb) / <alpha-value>)", 500: "rgb(var(--nx-ok-rgb) / <alpha-value>)" },
                emerald: { 400: "rgb(var(--nx-ok-rgb) / <alpha-value>)" },
                yellow: { 400: "rgb(var(--nx-warn-rgb) / <alpha-value>)", 500: "rgb(var(--nx-warn-rgb) / <alpha-value>)" },
                amber: { 400: "rgb(var(--nx-warn-rgb) / <alpha-value>)", 500: "rgb(var(--nx-warn-rgb) / <alpha-value>)" },
                blue: { 400: "rgb(var(--nx-blue-rgb) / <alpha-value>)", 500: "rgb(var(--nx-blue-rgb) / <alpha-value>)" },
                cyan: { 400: "rgb(var(--nx-teal-rgb) / <alpha-value>)", 600: "rgb(var(--nx-teal-rgb) / <alpha-value>)" },
                purple: { 400: "rgb(var(--nx-violet-rgb) / <alpha-value>)", 500: "rgb(var(--nx-violet-rgb) / <alpha-value>)" },
                pink: { 400: "rgb(var(--nx-plum-rgb) / <alpha-value>)" },
                "vudo-glow": "rgb(var(--nx-accent-rgb) / <alpha-value>)",
                "vudo-dark": "rgb(var(--nx-ground-rgb) / <alpha-value>)",
                "vudo-surface": "rgb(var(--nx-ground-rgb) / <alpha-value>)",
                mycelium: "rgb(var(--nx-accent-rgb) / <alpha-value>)",
                "veve-gold": "rgb(var(--nx-accent-rgb) / <alpha-value>)",
            },
            fontFamily: {
                mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
                display: ['"Cormorant Garamond"', "Georgia", "serif"],
                body: ["Inter", "system-ui", "sans-serif"],
                serif: ["Inter", "system-ui", "sans-serif"],
            },
        },
    },
    plugins: [],
} satisfies Config;
