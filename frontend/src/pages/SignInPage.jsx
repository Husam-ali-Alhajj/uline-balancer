import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { signIn } from "../api/auth.js";
import { useAuth } from "../auth/useAuth.js";
import { useCountdown } from "../hooks/useCountdown.js";
import logoFull from "../assets/logo-full.svg";

// Our API's sign-in errors in words (contracts/README.md). Anything else gets a general message.
function describeError(error) {
  switch (error?.code) {
    case "invalid_credentials":
      return "Wrong email or password";
    case "auth_unavailable":
    case "network_error":
      return "Can't reach the sign-in service";
    case "sign_in_disabled":
      return "Sign-in is not available on this server.";
    case "validation_error":
      return "Enter a valid email address and a password of at most 128 characters.";
    default:
      return "Sign-in failed. Try again.";
  }
}

export default function SignInPage() {
  const { user, ready, enabled } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from ?? "/balance";
  // Shown once: kept here, then removed from the history entry so a reload does not show it again.
  const [notice] = useState(location.state?.message ?? null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // 429: wait the Retry-After seconds (client.js falls back to 60), counting down; Sign in is off meanwhile.
  const [waitSeconds, startWait] = useCountdown();

  useEffect(() => {
    if (location.state?.message) navigate(".", { replace: true, state: { from } });
  }, [location.state, from, navigate]);

  if (!enabled) {
    return (
      <main className="space-y-2">
        <img src={logoFull} alt="U-Line Balancer" className="mb-4 h-14 w-auto" />
        <h1 className="text-[22px] font-semibold">Sign in</h1>
        <p className="text-sm text-text-2">Sign-in is not available here. You can use the app as a guest.</p>
      </main>
    );
  }
  if (ready && user && !busy) return <Navigate to={from} replace />;

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signIn(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      if (err.code === "rate_limited") startWait(err.retryAfter);
      setError(err.code === "rate_limited" ? null : describeError(err));
      setBusy(false);
    }
  }

  return (
    <main className="max-w-sm space-y-5">
      <img src={logoFull} alt="U-Line Balancer" className="h-14 w-auto" />
      <h1 className="text-[22px] font-semibold">Sign in</h1>
      {notice && (
        <p role="status" className="rounded border border-border bg-white px-3 py-2 text-sm">
          {notice}
        </p>
      )}
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1 text-sm font-medium">
          <span>Email</span>
          <input
            className="input"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          <span>Password</span>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {waitSeconds > 0 ? (
          <p role="alert" className="text-sm text-bad-text">
            Too many sign-in attempts. Try again in {waitSeconds} s.
          </p>
        ) : (
          error && (
            <p role="alert" className="text-sm text-bad-text">
              {error}
            </p>
          )
        )}
        <button
          type="submit"
          disabled={busy || waitSeconds > 0}
          className="h-9 rounded bg-teal px-3.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}
