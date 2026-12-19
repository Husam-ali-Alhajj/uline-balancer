import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell.jsx";
import AccountPage from "./pages/AccountPage.jsx";
import HistoryPage from "./pages/HistoryPage.jsx";
import InputPage from "./pages/InputPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import RunPage from "./pages/RunPage.jsx";
import SignInPage from "./pages/SignInPage.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/balance" replace />} />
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
