import type { Config } from "tailwindcss";

export default {
    content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
    theme: {
        extend: {
            colors: {
                // Status and category hues tuned for ivory
                red: { 400: "#A12C2C", 500: "#A12C2C" },
                green: { 400: "#1E6B47", 500: "#1E6B47" },
                emerald: { 400: "#1E6B47" },
                yellow: { 400: "#8A5A00", 500: "#8A5A00" },
                amber: { 400: "#8A5A00", 500: "#8A5A00" },
                blue: { 400: "#2D5FB4", 500: "#2D5FB4" },
                cyan: { 400: "#0B5563", 600: "#0B5563" },
                purple: { 400: "#6A4FB0", 500: "#6A4FB0" },
                pink: { 400: "#8A2F4F" },
                "vudo-glow": "#7D6530",
                "vudo-dark": "#F8F7F2",
                "vudo-surface": "#F8F7F2",
                mycelium: "#7D6530",
                "veve-gold": "#7D6530",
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
