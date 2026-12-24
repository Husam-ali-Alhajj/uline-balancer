import { useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { signOut } from "../api/auth.js";
import Button from "../components/ui/Button.jsx";
import Message from "../components/ui/Message.jsx";
import { Receipt, ReceiptRow } from "../components/ui/Receipt.jsx";
import { PageTitle, Section } from "../components/ui/Section.jsx";
import { Skeleton } from "../components/ui/States.jsx";
import { useAuth } from "../auth/useAuth.js";
import { useRunList } from "../hooks/useRunList.js";
import { savedRunsLabel } from "../lib/dashboard.js";

// The Account page (no screen in docs/design-v2; same style as the others): Profile (email, sign-in method, saved runs) and Session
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
      <main>
        <Title />
        <Message title="Sign-in is not available here" className="mt-6 max-w-2xl" actions={<Button variant="primary" to="/balance">Balance a line</Button>}>
          You can use the app as a guest. Guest runs are not saved.
        </Message>
      </main>
    );
  }

  return (
    <main>
      <Title />
      <div className="mt-[26px] grid grid-cols-2 items-start gap-11">
        <Receipt title="Profile">
          <div className="[&>:first-child]:border-t-0">
            <ReceiptRow label="Email">
              <span className="break-all">{user.email}</span>
            </ReceiptRow>
            <ReceiptRow label="Sign-in method">Email and password</ReceiptRow>
            <ReceiptRow label="Saved runs">
              <SavedRuns />
            </ReceiptRow>
          </div>
        </Receipt>
        <Section title="Session">
          <p className="mb-4 text-[18.5px] leading-[27px] text-ink-muted">
            Signing out returns you to guest mode. Saved runs stay in your account.
          </p>
          <Button onClick={handleSignOut}>Sign out</Button>
        </Section>
      </div>
    </main>
  );
}

const Title = () => <PageTitle sub="Sign-in details and saved runs.">Account</PageTitle>;

// GET /runs length, the same number as History's total ("50+" for a full list).
function SavedRuns() {
  const { data, isPending, isError } = useRunList();
  if (isPending) return <Skeleton className="h-3 w-6" />;
  if (isError) return "Can't load";
  return <span data-testid="saved-runs">{savedRunsLabel(data.length)}</span>;
}
