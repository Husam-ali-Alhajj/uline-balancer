import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { SESSION_KEY, getAuthConfig, loadSession, onSessionChange } from "../api/auth.js";
import { SESSION_ENDED_MESSAGE, onSessionEnded } from "../api/client.js";
import { AuthContext } from "./useAuth.js";

const MOCKS = import.meta.env.VITE_USE_MOCKS === "true"; // the mock API has no sign-in

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(() => loadSession()?.user ?? null);
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(MOCKS); // false until the server said whether sign-in is on
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // Sign-in is on only when the backend says so; off in mock mode or when the backend cannot be asked.
  useEffect(() => {
    if (MOCKS) return;
    getAuthConfig()
      .then((config) => setEnabled(config?.enabled === true))
      .catch(() => setEnabled(false))
      .finally(() => setReady(true));
  }, []);

  // The stored session changed: in this tab (sign-in, refresh, sign-out) or in another tab ("storage" event).
  useEffect(() => {
    const update = () => setUser(loadSession()?.user ?? null);
    const onStorage = (e) => {
      if (e.key === SESSION_KEY || e.key === null) update();
    };
    window.addEventListener("storage", onStorage);
    const unsubscribe = onSessionChange(update);
    return () => {
      window.removeEventListener("storage", onStorage);
      unsubscribe();
    };
  }, []);

  // A different user (or none) must not see the previous user's cached runs.
  const userId = user?.id ?? null;
  const previousUserId = useRef(userId);
  useEffect(() => {
    if (previousUserId.current !== userId) queryClient.clear();
    previousUserId.current = userId;
  }, [userId, queryClient]);

  // Our API rejected the session (client.js already forgot it): ask the user to sign in again.
  useEffect(
    () =>
      onSessionEnded(() => {
        const from = window.location.pathname + window.location.search;
        navigate("/sign-in", { state: { from, message: SESSION_ENDED_MESSAGE } });
      }),
    [navigate],
  );

  // A stored session only counts while sign-in is on.
  const value = { user: enabled ? user : null, ready, enabled };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
