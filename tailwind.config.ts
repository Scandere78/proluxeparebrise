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
        // Les deux couleurs du logo du garage ouvert : la principale, et celle qui attire l'œil.
        live: color("live"),
        touch: color("touch"),
      },
      fontFamily: { sans: ["var(--font-text)", "system-ui", "sans-serif"] },
      // Le back-office met ces variables à zéro : tout y est à angle droit.
      borderRadius: {
        DEFAULT: "var(--round, 12px)",
        tile: "var(--round, 20px)",
        sm: "var(--round, 0.125rem)",
        md: "var(--round, 0.375rem)",
        lg: "var(--round, 0.5rem)",
        xl: "var(--round, 0.75rem)",
        "2xl": "var(--round, 1rem)",
      },
      maxWidth: { wrap: "1240px" },
      transitionTimingFunction: { out: "cubic-bezier(.2,.8,.2,1)" },
    },
  },
};

export default config;
