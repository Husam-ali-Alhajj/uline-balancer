import { Link, NavLink } from "react-router-dom";
import BackendStatus from "./BackendStatus.jsx";
import SidebarAccount from "./SidebarAccount.jsx";
import { navItems } from "./navItems.jsx";

// Layout from docs/design/design/Main.dc.html (sidebar).
export default function Sidebar() {
  return (
    <aside className="flex w-56 flex-none flex-col gap-6 bg-navy px-3 py-[18px] text-[#B7C4CE]">
      <Link to="/balance" className="flex items-center gap-2.5 rounded px-2.5">
        <svg width="22" height="22" viewBox="0 0 30 30" aria-hidden="true">
          <path
            d="M6 4 V17 A9 9 0 0 0 24 17 V4"
            fill="none"
            stroke="#159A91"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
        </svg>
        <span className="text-[15px] font-semibold tracking-[-0.01em] text-white">U-Line Balancer</span>
      </Link>

      <nav aria-label="Main" className="flex flex-col gap-0.5">
        {navItems
          .filter((item) => item.ready)
          .map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                "flex h-9 items-center gap-2.5 rounded px-2.5 text-sm font-medium " +
                (isActive ? "bg-navy-2 text-white [&>svg]:text-teal-2" : "hover:text-white")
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
