import { useSyncExternalStore } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { getSnapshot, subscribe } from "../api/client.js";
import BackendStatus from "./BackendStatus.jsx";
import ErrorBoundary from "./ErrorBoundary.jsx";
import FolderHeader from "./FolderHeader.jsx";
import WakingBanner from "./WakingBanner.jsx";

// Every page renders inside this: a folder on the desk, its header with the tabs, and the page as a sheet of paper.
// The paper is open at the bottom: it always reaches the end of the window, and the whole folder scrolls.
export default function AppShell() {
  const slow = useSyncExternalStore(subscribe, getSnapshot);
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-screen flex-col bg-desk px-3.5 pt-3.5 text-ink">
      <div className="folder mx-auto flex w-full max-w-[1412px] flex-1 flex-col rounded-t-folder bg-folder px-3 pt-3">
        <FolderHeader />
        <div className="paper relative flex-1 rounded-t-paper bg-paper px-[34px] pb-10 pt-[30px]">
          <div className="app-page">
            <BackendStatus />
            {slow && <WakingBanner />}
            <ErrorBoundary resetKey={pathname}>
              <Outlet />
            </ErrorBoundary>
          </div>
        </div>
      </div>
    </div>
  );
}
