import { Link, NavLink } from "react-router-dom";
import BackendStatus from "./BackendStatus.jsx";
import SidebarAccount from "./SidebarAccount.jsx";
import { navItems } from "./navItems.jsx";
import logoMark from "../assets/logo-mark.svg";

// Layout from docs/design/Main.dc.html (sidebar).
export default function Sidebar() {
  return (
    <aside className="flex w-56 flex-none flex-col gap-6 bg-navy px-3 py-[18px] text-[#B7C4CE]">
      <Link to="/dashboard" className="flex items-center gap-2.5 rounded px-2.5">
        <img src={logoMark} alt="" width="24" height="24" />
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
