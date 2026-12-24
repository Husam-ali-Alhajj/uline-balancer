import { Link, NavLink, useLocation } from "react-router-dom";
import BackendStatus from "./BackendStatus.jsx";
import SidebarAccount from "./SidebarAccount.jsx";
import { navItems } from "./navItems.jsx";
import logoMark from "../assets/logo/logo-mark-on-dark.svg";

// Layout from docs/design/Main.dc.html (sidebar).
const ITEM_STEP = 48; // a nav item (44 px) and the gap under it (4 px)
const items = navItems.filter((item) => item.ready);

export default function Sidebar() {
  const { pathname } = useLocation();
  const active = items.findIndex((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));
  return (
    // Stays in place while the page scrolls; scrolls by itself only in a window too short for it. Print is unchanged.
    <aside className="sticky top-0 flex h-screen w-[264px] flex-none flex-col gap-7 overflow-y-auto bg-navy px-3.5 py-6 text-[#B7C4CE] print:static print:h-auto print:overflow-visible">
      <Link to="/dashboard" className="flex items-center gap-3 rounded px-2.5">
        <img src={logoMark} alt="" className="h-9 w-auto" />
        <span className="text-[19px] font-semibold tracking-[-0.01em] text-white">U-Line Balancer</span>
      </Link>

      <nav aria-label="Main" className="relative flex flex-col gap-1">
        {/* The active state, one element that slides between items; hidden on pages outside the nav. */}
        <span
          aria-hidden="true"
          className={`nav-indicator ${active < 0 ? "opacity-0" : ""}`}
          style={{ transform: `translateY(${Math.max(0, active) * ITEM_STEP}px)` }}
        />
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              "relative flex h-11 items-center gap-3 rounded px-3.5 text-[15px] font-medium transition-colors duration-200 ease-out " +
              (isActive ? "text-white [&>svg]:text-[#5CD1C6]" : "hover:bg-white/5 hover:text-white")
            }
          >
            {item.icon}
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="flex-1" />

      <BackendStatus />

      <SidebarAccount />
    </aside>
  );
}
