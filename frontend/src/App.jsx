import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell.jsx";
import InputPage from "./pages/InputPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import RunPage from "./pages/RunPage.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/balance" replace />} />
        <Route path="/balance" element={<InputPage />} />
        <Route path="/runs/:runId" element={<RunPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
