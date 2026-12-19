import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { useAuth } from "./auth/useAuth.js";
import { useHasHistory } from "./hooks/useRunList.js";
import AccountPage from "./pages/AccountPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import HistoryPage from "./pages/HistoryPage.jsx";
import InputPage from "./pages/InputPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import ReportPage from "./pages/ReportPage.jsx";
import RunPage from "./pages/RunPage.jsx";
import SignInPage from "./pages/SignInPage.jsx";

export default function App() {
  return (
    <Routes>
      {/* The PDF report: its own A4 page, outside the app shell (no sidebar). */}
      <Route
        path="/runs/:runId/report"
        element={
          <ErrorBoundary resetKey="report">
            <ReportPage />
          </ErrorBoundary>
        }
      />
      <Route element={<AppShell />}>
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/balance" element={<InputPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/runs/:runId" element={<RunPage />} />
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

// "/": the Dashboard when signed in (or with the mock API), Balance a line for guests. Waits until sign-in is known.
function Home() {
  const { ready } = useAuth();
  const hasHistory = useHasHistory();
  if (!ready) return null;
  return <Navigate to={hasHistory ? "/dashboard" : "/balance"} replace />;
}
