import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";

// Each page is its own chunk, loaded on first visit.
const AccountPage = lazy(() => import("./pages/AccountPage.jsx"));
const ComparePage = lazy(() => import("./pages/ComparePage.jsx"));
const DashboardPage = lazy(() => import("./pages/DashboardPage.jsx"));
const ExamplesPage = lazy(() => import("./pages/ExamplesPage.jsx"));
const HistoryPage = lazy(() => import("./pages/HistoryPage.jsx"));
const InputPage = lazy(() => import("./pages/InputPage.jsx"));
const MethodPage = lazy(() => import("./pages/MethodPage.jsx"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage.jsx"));
const ReportPage = lazy(() => import("./pages/ReportPage.jsx"));
const RunPage = lazy(() => import("./pages/RunPage.jsx"));
const SignInPage = lazy(() => import("./pages/SignInPage.jsx"));

// A quiet fallback: nothing is drawn while a page chunk loads (navigations keep the old page, as they run in a
// transition), so there is no spinner flash.
const page = (element) => <Suspense fallback={null}>{element}</Suspense>;

export default function App() {
  return (
    <Routes>
      {/* The PDF report: its own A4 page, outside the app shell (no folder). */}
      <Route
        path="/runs/:runId/report"
        element={
          <ErrorBoundary resetKey="report">{page(<ReportPage />)}</ErrorBoundary>
        }
      />
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={page(<DashboardPage />)} />
        <Route path="/balance" element={page(<InputPage />)} />
        <Route path="/examples" element={page(<ExamplesPage />)} />
        <Route path="/history" element={page(<HistoryPage />)} />
        <Route path="/compare" element={page(<ComparePage />)} />
        <Route path="/method" element={page(<MethodPage />)} />
        <Route path="/runs/:runId" element={page(<RunPage />)} />
        <Route path="/sign-in" element={page(<SignInPage />)} />
        <Route path="/account" element={page(<AccountPage />)} />
        <Route path="*" element={page(<NotFoundPage />)} />
      </Route>
    </Routes>
  );
}
