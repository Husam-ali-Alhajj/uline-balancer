import { useSyncExternalStore } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { getSnapshot, subscribe } from "./api/client.js";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import InputPage from "./pages/InputPage.jsx";
import RunPage from "./pages/RunPage.jsx";

export default function App() {
  const slow = useSyncExternalStore(subscribe, getSnapshot);
  const { pathname } = useLocation();

  return (
    <div className="mx-auto max-w-6xl p-6">
      {slow && (
        <div role="status" className="mb-4 rounded bg-amber-100 px-4 py-2 text-amber-900">
          Waking up the server, this can take up to 30 seconds...
        </div>
      )}
      <header className="mb-6 flex items-baseline justify-between">
        <Link to="/" className="text-xl font-semibold">
          U-Line Balancer
        </Link>
        <span className="text-sm text-slate-500">
          {import.meta.env.VITE_USE_MOCKS === "true" ? "mock API" : "live API"}
        </span>
      </header>
      <ErrorBoundary resetKey={pathname}>
        <Routes>
          <Route path="/" element={<InputPage />} />
          <Route path="/runs/:runId" element={<RunPage />} />
        </Routes>
      </ErrorBoundary>
    </div>
  );
}
