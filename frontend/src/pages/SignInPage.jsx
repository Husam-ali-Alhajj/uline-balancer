import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { signIn } from "../api/auth.js";
import { useAuth } from "../auth/useAuth.js";
import { useCountdown } from "../hooks/useCountdown.js";
import ExampleLine from "../components/line/ExampleLine.jsx";
import Button from "../components/ui/Button.jsx";
import { Field, TextInput } from "../components/ui/Field.jsx";
import Message from "../components/ui/Message.jsx";
import { PageTitle } from "../components/ui/Section.jsx";

// Our API's sign-in errors in words (contracts/README.md): [what happened, what to do]. Anything else gets a general message.
function describeError(error) {
  switch (error?.code) {
    case "invalid_credentials":
      return ["Wrong email or password", "Check both and try again."];
    case "auth_unavailable":
    case "network_error":
      return ["Can't reach the sign-in service", "Try again in a moment. You can also use the app as a guest."];
    case "sign_in_disabled":
      return ["Sign-in is not available right now", "You can use the app as a guest."];
    case "validation_error":
      return ["Sign-in failed", "Enter a valid email address and a password of at most 128 characters."];
    default:
      return ["Sign-in failed", "Please try again."];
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
  // The session ended (AuthProvider). Shown once: kept here, then removed from the history entry so a reload does not show it again.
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
      <Page>
        <PageTitle>Sign in</PageTitle>
        <Message title="Sign-in is not available here" className="mt-6" compact actions={<Button variant="primary" to="/balance">Balance a line</Button>}>
          You can use the app as a guest. Guest runs are not saved.
        </Message>
      </Page>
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
    <Page>
      <PageTitle sub="Save your runs and see them in History.">Sign in</PageTitle>
      {notice && (
        <Message title="Your session ended" compact className="mt-5" data-testid="session-ended">
          Sign in again to go back to the page you were on.
        </Message>
      )}
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <Field id="email" label="Email">
          <TextInput id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field id="password" label="Password">
          <TextInput
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {waitSeconds > 0 ? (
          <Message title="Too many sign-in attempts" compact data-testid="sign-in-wait">
            <span aria-live="off">
              You can try again in <span className="num">{waitSeconds}</span> {waitSeconds === 1 ? "second" : "seconds"}.
            </span>
          </Message>
        ) : (
          error && (
            <Message tone="error" title={error[0]} compact data-testid="sign-in-error">
              {error[1]}
            </Message>
          )
        )}
        <Button type="submit" variant="primary" disabled={busy || waitSeconds > 0} className="mt-1 min-h-[50px] w-full">
          {busy ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </Page>
  );
}

// The example line on the left, the form on the right (docs/design-v2/screens/13-sign-in).
function Page({ children }) {
  return (
    <main className="grid grid-cols-[minmax(0,1.25fr)_420px] items-center gap-[70px] pb-10 pt-5">
      <ExampleLine />
      <div>{children}</div>
    </main>
  );
}
