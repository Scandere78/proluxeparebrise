import type { Config } from "tailwindcss";

const color = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

/** Les couleurs viennent de `data-site` (styles/globals.css) : un même composant sert les deux marques. */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: color("ink"),
        dim: color("dim"),
        deep: color("deep"),
        brand: color("brand"),
        action: { DEFAULT: color("action"), dark: color("action-dark") },
        mist: color("mist"),
        line: color("line"),
        sun: "#fff200",
        sky: "#ddeefd",
        hero: color("hero"),
        // Les couleurs des garages, quand les deux se côtoient au back-office.
        proluxe: "#e4121c",
        centrale: "#0070c4",
      },
      fontFamily: { sans: ["var(--font-text)", "system-ui", "sans-serif"] },
      borderRadius: { DEFAULT: "12px", tile: "20px" },
      maxWidth: { wrap: "1240px" },
      transitionTimingFunction: { out: "cubic-bezier(.2,.8,.2,1)" },
    },
  },
};

export default config;
