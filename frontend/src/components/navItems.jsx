// Sidebar navigation, in display order. Items with ready: false are hidden until their page exists.
// Icons are copied from docs/design/design/Main.dc.html.
const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  className: "flex-none",
};

export const navItems = [
  {
    to: "/dashboard",
    label: "Dashboard",
    ready: false,
    icon: (
      <svg {...iconProps}>
        <rect x="3" y="3" width="7" height="8" rx="1" />
        <rect x="14" y="3" width="7" height="5" rx="1" />
        <rect x="14" y="12" width="7" height="9" rx="1" />
        <rect x="3" y="15" width="7" height="6" rx="1" />
      </svg>
    ),
  },
  {
    to: "/balance",
    label: "Balance a line",
    ready: true,
    icon: (
      <svg {...iconProps}>
        <path d="M6 4v9a6 6 0 0 0 12 0V4" />
      </svg>
    ),
  },
  {
    to: "/history",
    label: "History",
    ready: false,
    icon: (
      <svg {...iconProps}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    ),
  },
];
