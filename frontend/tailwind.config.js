/** @type {import('tailwindcss').Config} */
// The new design's tokens live in src/styles/tokens.css; the names below point at them. The old palette
// (docs/design/reference/tokens.txt) stays until every page is rebuilt.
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
        // The old palette.
        navy: { DEFAULT: "#142331", 2: "#203647" },
        steel: "#526574",
        teal: { DEFAULT: "#087E78", 2: "#159A91" },
        bg: "#F3F5F5",
        surf2: "#E9EFF0",
        text: { DEFAULT: "#19272F", 2: "#5C6B74" },
        border: "#DCE3E5",
        ok: { DEFAULT: "#278363", text: "#1E6B50" },
        warn: { DEFAULT: "#C38A35", text: "#7A5410" },
        bad: { DEFAULT: "#BC514B", text: "#A3403B" },
        info: { DEFAULT: "#477DAB", text: "#2F5F8A" },
        belt: "#D9E2E6",
        sel: "#E4F1F0",
      },
      fontFamily: {
        serif: "var(--font-serif)",
        mono: "var(--font-mono)",
        hand: "var(--font-hand)",
      },
      // Body text is 15 px. The PDF report sets its own sizes, so this does not reach it.
      fontSize: { sm: ["15px", "22px"] },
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
      backgroundImage: {
        hatch: "repeating-linear-gradient(45deg,#BCCBD1 0 3px,#E9EFF0 3px 6px)",
      },
    },
    // Borders instead of shadows: the only shadow is the task popover.
    boxShadow: {
      none: "none",
      popover: "0 4px 16px rgba(20, 35, 49, 0.16)",
    },
  },
  plugins: [],
};
