import { useEffect, useLayoutEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { loadSession, signOut } from "../api/auth.js";
import { useAuth } from "../auth/useAuth.js";
import { useHasHistory } from "../hooks/useRunList.js";
import { raiseTab } from "../lib/motion.js";
import logo from "../assets/logo/logo-header.svg";

// The top of the folder (docs/design-v2/DESIGN.md, "Folder and page"): logo, tabs, account. It stays at the top; the page
// scrolls under it.
const TABS = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/balance", label: "Balance a line" },
  { to: "/examples", label: "Examples" },
  { to: "/history", label: "History" }, // signed-in users only
  { to: "/method", label: "Method" },
];

export default function FolderHeader() {
  const { ready } = useAuth();
  const hasHistory = useHasHistory();
  // While the server has not answered yet (it may be waking up), a stored session already shows the History tab.
  const showHistory = hasHistory || (!ready && loadSession() !== null);
  const tabs = TABS.filter((tab) => tab.to !== "/history" || showHistory);
  const active = useActiveTab(tabs);

  // Changing the page moves only its tab.
  const nav = useRef(null);
  const last = useRef(active.to);
  useLayoutEffect(() => {
    if (last.current === active.to) return;
    last.current = active.to;
    raiseTab(nav.current.querySelector("[aria-current]"));
  }, [active.to]);

  return (
    <header className="sticky top-0 z-20 -mx-3 flex items-end gap-8 rounded-t-folder bg-folder pl-[26px] pr-[22px] pt-3 print:static">
      <Link to="/dashboard" className="mb-2.5 flex flex-none items-center gap-3 rounded text-[25px] font-semibold leading-[30px]">
        <img src={logo} alt="" width="33" height="44" />
        U-Line Balancer
      </Link>
      <nav ref={nav} aria-label="Main" className="flex flex-none items-end gap-1.5">
        {tabs.map((tab) => (
          <Tab key={tab.to} {...tab} current={tab.to === active.to ? active.current : undefined} />
        ))}
      </nav>
      <HeaderAccount />
    </header>
  );
}

// The tab of the current page. A run has no tab of its own: it keeps the tab it was opened from, and "Balance a line"
// when it was opened by its address. Compare belongs to History. Kept in sessionStorage, so a reload does not change the tab.
const LAST_TAB_KEY = "uline.lastTab";

function useActiveTab(tabs) {
  const location = useLocation();
  const pathname = location.pathname === "/compare" ? "/history" : location.pathname;
  const own = tabs.find((tab) => pathname === tab.to || pathname.startsWith(`${tab.to}/`))?.to;
  useEffect(() => {
    if (!own) return;
    try {
      sessionStorage.setItem(LAST_TAB_KEY, own);
    } catch {
      // Storage is blocked: a run then shows "Balance a line".
    }
  }, [own]);
  if (own) return { to: own, current: "page" };
  if (!pathname.startsWith("/runs/")) return { to: null };
  let last = null;
  try {
    last = sessionStorage.getItem(LAST_TAB_KEY);
  } catch {
    // as above
  }
  return { to: tabs.some((tab) => tab.to === last) ? last : "/balance", current: "true" };
}

// The active tab is paper: it covers the page's top edge by 4 px, so no line shows between them.
function Tab({ to, label, current }) {
  return (
    <Link to={to} aria-current={current} className={`folder-tab ${current ? "folder-tab-active" : ""}`}>
      {label}
      {current && (
        <>
          <Corner side="left" d="M14 0V14H0A14 14 0 0 0 14 0Z" />
          <Corner side="right" d="M0 0V14H14A14 14 0 0 1 0 0Z" />
        </>
      )}
    </Link>
  );
}

function Corner({ side, d }) {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      className="absolute bottom-1 fill-paper"
      style={{ [side]: "-13.5px" }}
    >
      <path d={d} />
    </svg>
  );
}

const button = "btn flex-none rounded-control border-[1.5px] border-ink px-4 py-2.5 font-semibold";

// Guest: a reminder and Sign in. Signed in: the account link with the email, and Sign out (AuthProvider then goes to
// the Dashboard). Empty until the server has said whether sign-in is on.
function HeaderAccount() {
  const { user, ready, enabled } = useAuth();
  const location = useLocation();
  if (!ready) return null;
  return (
    <div className="mb-2.5 ml-auto flex min-w-0 items-center gap-3.5 font-mono text-[14px] font-medium leading-[19px]">
      {user ? (
        <>
          <Link to="/account" title={user.email} className="min-w-0 rounded text-right hover:underline">
            <span className="block font-semibold">Account</span>
            <span className="block max-w-[300px] truncate text-[12px] leading-4 text-ink-muted">
              {user.email}
            </span>
          </Link>
          <button type="button" onClick={signOut} className={button}>
            Sign out
          </button>
        </>
      ) : (
        <>
          <span>Guest, runs are not saved</span>
          {enabled && (
            <Link
              to="/sign-in"
              state={{ from: location.pathname + location.search }}
              className={`${button} bg-ink text-paper`}
            >
              Sign in
            </Link>
          )}
        </>
      )}
    </div>
  );
}
