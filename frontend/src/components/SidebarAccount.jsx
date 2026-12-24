import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth.js";

// Two letters from the email address, for the badge: "jane.doe@..." -> "JD", "user@..." -> "US".
function initials(email = "") {
  const parts = email.split("@")[0].split(/[._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

// Sidebar footer: the account (Main.dc.html) when signed in, else the guest box (Balance.dc.html).
export default function SidebarAccount() {
  const { user, ready, enabled } = useAuth();
  const location = useLocation();

  if (!ready) return null;
  if (user) {
    return (
      <div className="border-t border-[#26394A] pt-3">
        <Link to="/account" className="flex items-center gap-2.5 rounded px-2.5 py-2 hover:bg-navy-2">
          <span className="flex h-7 w-7 flex-none items-center justify-center rounded-[5px] bg-navy-2 font-mono text-xs font-medium text-white">
            {initials(user.email)}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-[14.5px] font-medium text-white">Account</span>
            <span className="truncate text-xs text-[#9DB0BD]">{user.email}</span>
          </span>
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 border-t border-[#26394A] pt-3.5">
      <div className="text-[14px] font-semibold text-white">Guest mode</div>
      <div className="text-[13.5px] leading-[1.45] text-[#9DB0BD]">
        Runs are not saved and do not appear in History.
      </div>
      {enabled && (
        <Link
          to="/sign-in"
          state={{ from: location.pathname + location.search }}
          className="btn flex h-8 items-center justify-center rounded-[5px] border border-[#3A5266] text-[14.5px] font-medium text-white hover:bg-navy-2"
        >
          Sign in
        </Link>
      )}
    </div>
  );
}
