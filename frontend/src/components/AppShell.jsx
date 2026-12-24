import { useSyncExternalStore } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { getSnapshot, subscribe } from "../api/client.js";
import ErrorBoundary from "./ErrorBoundary.jsx";
import Sidebar from "./Sidebar.jsx";
import WakingBanner from "./WakingBanner.jsx";

// Every page renders inside this: the sidebar on the left, the page on the right.
export default function AppShell() {
  const slow = useSyncExternalStore(subscribe, getSnapshot);
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="min-w-0 flex-1 px-8 pb-14 pt-8">
        <div className="app-page mx-auto max-w-[1320px]">
          {slow && <WakingBanner />}
          <ErrorBoundary resetKey={pathname}>
            <Outlet />
          </ErrorBoundary>
        </div>
      </div>
    </div>
  );
}
