import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { signIn } from "../api/auth.js";
import { useAuth } from "../auth/useAuth.js";
import { useCountdown } from "../hooks/useCountdown.js";
import logoFull from "../assets/logo/logo-full.svg";

// Our API's sign-in errors in words (contracts/README.md). Anything else gets a general message.
function describeError(error) {
  switch (error?.code) {
    case "invalid_credentials":
      return "Wrong email or password";
    case "auth_unavailable":
    case "network_error":
      return "Can't reach the sign-in service";
    case "sign_in_disabled":
      return "Sign-in is not available right now.";
    case "validation_error":
      return "Enter a valid email address and a password of at most 128 characters.";
    default:
      return "Sign-in failed. Try again.";
  }
}

// The "return to" path, only if it is a path inside this app: it starts with one "/" (not "//"), has no
// scheme and no control characters or backslashes, so it cannot send the browser to another site.
function internalPath(path) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return null;
  if (/[\\\u0000-\u001F\u007F]/.test(path) || /^[a-z][a-z0-9+.-]*:/i.test(path)) return null;
  return path;
}

export default function SignInPage() {
  const { user, ready, enabled } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  // Used only once signed in, so the fallback is the Dashboard.
  const from = internalPath(location.state?.from) ?? "/dashboard";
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
        <h1 className="page-title">Sign in</h1>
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
    <main className="max-w-md space-y-5">
      <img src={logoFull} alt="U-Line Balancer" className="h-14 w-auto" />
      <div>
        <h1 className="page-title">Sign in</h1>
        <p className="mt-1.5 text-sm text-text-2">Save your runs and see them in History.</p>
      </div>
      {notice && (
        <p role="status" className="rounded border border-border bg-white px-3 py-2 text-sm">
          {notice}
        </p>
      )}
      <form onSubmit={submit} className="card space-y-4 rounded-lg border border-border bg-white p-6">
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
          className="btn h-10 rounded bg-teal px-3.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}
