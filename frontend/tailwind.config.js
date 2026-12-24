/** @type {import('tailwindcss').Config} */
// The design's tokens live in src/styles/tokens.css; the names below point at them.
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "var(--ink)", muted: "var(--ink-muted)" },
        paper: "var(--paper)",
        card: "var(--card)",
        folder: "var(--folder)",
        tab: "var(--tab)",
        desk: "var(--desk)",
        floor: { DEFAULT: "var(--floor)", edge: "var(--floor-edge)" },
        rule: "var(--rule)",
        idle: "var(--idle)",
        marker: "var(--marker)", // only the efficiency number
        pencil: "var(--red)", // --red; named so it cannot be mixed up with Tailwind's red-600
      },
      fontFamily: {
        serif: "var(--font-serif)",
        mono: "var(--font-mono)",
        hand: "var(--font-hand)",
      },
      borderRadius: {
        DEFAULT: "6px",
        box: "var(--radius-box)",
        control: "var(--radius-control)",
        station: "var(--radius-station)",
        folder: "var(--radius-folder)",
        paper: "var(--radius-paper)",
      },
      transitionTimingFunction: { arrive: "var(--ease-out)", drop: "var(--ease-drop)" },
      transitionDuration: { press: "var(--t-press)", select: "var(--t-select)", panel: "var(--t-panel)" },
    },
  },
  plugins: [],
};
