import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { signOut } from "../api/auth.js";
import { useAuth } from "../auth/useAuth.js";
import { useRunList } from "../hooks/useRunList.js";
import { savedRunsLabel } from "../lib/dashboard.js";

// The Account page (docs/design/Account.dc.html): Profile (email, sign-in method, saved runs) and Session
// (Sign out, which lands on Balance a line as a guest). A guest is sent to sign in and comes back here after.
export default function AccountPage() {
  const { user, ready, enabled } = useAuth();
  const navigate = useNavigate();
  // Set before the session is cleared, so this page does not send the now-guest user to the sign-in page.
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    navigate("/balance", { replace: true });
    await signOut(); // forgets the session at once; the server call is best effort
  }

  if (!ready || signingOut) return null;
  if (!user) {
    if (enabled) return <Navigate to="/sign-in" replace state={{ from: "/account" }} />;
    return (
      <main className="space-y-4">
        <Header />
        <p className="text-sm text-text-2">
          Sign-in is not available here, so you are using the app as a guest.{" "}
          <Link to="/balance" className="font-medium text-teal underline">
            Balance a line
          </Link>
        </p>
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-5">
      <Header />
      <div className="flex max-w-[520px] flex-col gap-5">
        <Card title="Profile">
          <div className="px-4 pb-1.5">
            <Row label="Email">
              <span className="font-mono text-[13px]">{user.email}</span>
            </Row>
            <Row label="Sign-in method">Email and password</Row>
            <Row label="Saved runs">
              <SavedRuns />
            </Row>
          </div>
        </Card>
        <Card title="Session">
          <div className="px-4 pb-4 pt-1">
            <p className="mb-3 text-[13.5px] leading-normal text-text-2">
              Signing out returns you to guest mode. Saved runs stay in your account.
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex h-9 items-center rounded border border-[#BFCBD1] bg-white px-3.5 text-sm font-medium"
            >
              Sign out
            </button>
          </div>
        </Card>
      </div>
    </main>
  );
}

// GET /runs length, the same number as History's total ("50+" for a full list).
function SavedRuns() {
  const { data, isPending, isError } = useRunList();
  if (isPending) return <span className="inline-block h-3 w-6 rounded bg-surf2 align-middle" aria-hidden="true" />;
  if (isError) return <span className="text-text-2">Can&apos;t load</span>;
  return (
    <span className="num font-mono text-[13px]" data-testid="saved-runs">
      {savedRunsLabel(data.length)}
    </span>
  );
}

function Header() {
  return (
    <div>
      <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">Account</h1>
      <p className="mt-1 text-sm text-text-2">Sign-in details and saved runs.</p>
    </div>
  );
}

function Card({ title, children }) {
  return (
    <section className="min-w-0 rounded-lg border border-border bg-white">
      <div className="px-4 pb-2 pt-3.5">
        <h2 className="text-sm font-semibold">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }) {
  return (
    <div className="flex items-baseline justify-between border-t border-border py-[9px] text-[13.5px]">
      <span className="text-text-2">{label}</span>
      {children}
    </div>
  );
}
