import { useSyncExternalStore } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { getSnapshot, subscribe } from "../api/client.js";
import ErrorBoundary from "./ErrorBoundary.jsx";
import Sidebar from "./Sidebar.jsx";

// Every page renders inside this: the sidebar on the left, the page on the right.
export default function AppShell() {
  const slow = useSyncExternalStore(subscribe, getSnapshot);
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="min-w-0 flex-1 px-10 pb-12 pt-7">
        {slow && (
          <div role="status" className="mb-4 rounded bg-amber-100 px-4 py-2 text-amber-900">
            Waking up the server, this can take up to 30 seconds...
          </div>
        )}
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </div>
    </div>
  );
}
