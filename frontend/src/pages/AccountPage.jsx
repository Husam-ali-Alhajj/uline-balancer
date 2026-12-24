import { useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { signOut } from "../api/auth.js";
import Button from "../components/ui/Button.jsx";
import Message from "../components/ui/Message.jsx";
import { useAuth } from "../auth/useAuth.js";
import { useRunList } from "../hooks/useRunList.js";
import { savedRunsLabel } from "../lib/dashboard.js";

// The Account page (docs/design/Account.dc.html): Profile (email, sign-in method, saved runs) and Session
// (Sign out, which lands on the Dashboard as a guest). A guest is sent to sign in and comes back here after.
export default function AccountPage() {
  const { user, ready, enabled } = useAuth();
  const navigate = useNavigate();
  // Set before the session is cleared, so this page does not send the now-guest user to the sign-in page.
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    navigate("/dashboard", { replace: true });
    await signOut(); // forgets the session at once; the server call is best effort
  }

  // Signed out in another tab while this page is open: AuthProvider goes to the Dashboard, so not to sign-in here.
  const hadUser = useRef(false);
  if (user) hadUser.current = true;

  if (!ready || signingOut || (!user && hadUser.current)) return null;
  if (!user) {
    if (enabled) return <Navigate to="/sign-in" replace state={{ from: "/account" }} />;
    return (
      <main className="space-y-4">
        <Header />
        <Message title="Sign-in is not available here" className="max-w-2xl" actions={<Button variant="primary" to="/balance">Balance a line</Button>}>
          You can use the app as a guest. Guest runs are not saved.
        </Message>
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-5">
      <Header />
      <div className="grid grid-cols-2 items-start gap-5">
        <Card title="Profile">
          <div className="px-5 pb-1.5">
            <Row label="Email">
              <span className="font-mono text-[14px]">{user.email}</span>
            </Row>
            <Row label="Sign-in method">Email and password</Row>
            <Row label="Saved runs">
              <SavedRuns />
            </Row>
          </div>
        </Card>
        <Card title="Session">
          <div className="px-5 pb-4 pt-1">
            <p className="mb-3 text-[14.5px] leading-normal text-text-2">
              Signing out returns you to guest mode. Saved runs stay in your account.
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              className="btn inline-flex h-10 items-center rounded border border-[#BFCBD1] bg-white px-3.5 text-sm font-medium"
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
  if (isPending) return <span className="inline-block skeleton h-3 w-6 rounded align-middle" aria-hidden="true" />;
  if (isError) return <span className="text-text-2">Can&apos;t load</span>;
  return (
    <span className="num font-mono text-[14px]" data-testid="saved-runs">
      {savedRunsLabel(data.length)}
    </span>
  );
}

function Header() {
  return (
    <div>
      <h1 className="page-title">Account</h1>
      <p className="mt-1 text-sm text-text-2">Sign-in details and saved runs.</p>
    </div>
  );
}

function Card({ title, children }) {
  return (
    <section className="min-w-0 card rounded-lg border border-border bg-white">
      <div className="px-5 pb-2.5 pt-4">
        <h2 className="text-sm font-semibold">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }) {
  return (
    <div className="flex items-baseline justify-between border-t border-border py-[9px] text-[14.5px]">
      <span className="text-text-2">{label}</span>
      {children}
    </div>
  );
}
