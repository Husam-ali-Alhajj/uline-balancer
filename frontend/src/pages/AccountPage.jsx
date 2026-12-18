import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { signOut } from "../api/auth.js";
import { useAuth } from "../auth/useAuth.js";

export default function AccountPage() {
  const { user, ready, enabled } = useAuth();
  const location = useLocation();
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    await signOut(); // clears the stored session; AuthProvider then makes this page show the guest view
    setBusy(false);
  }

  if (!ready) return null;
  return (
    <main className="space-y-4">
      <h1 className="text-[22px] font-semibold">Account</h1>
      {user ? (
        <div className="space-y-4">
          <p className="text-sm">
            Signed in as <span className="font-medium">{user.email}</span>
          </p>
          <button
            onClick={handleSignOut}
            disabled={busy}
            className="h-9 rounded border border-border bg-white px-3.5 text-sm font-medium disabled:opacity-50"
          >
            {busy ? "Signing out..." : "Sign out"}
          </button>
        </div>
      ) : (
        <div className="space-y-2 text-sm">
          <p>You are using the app as a guest. Runs are not saved and do not appear in History.</p>
          {enabled && (
            <Link to="/sign-in" state={{ from: location.pathname }} className="font-medium text-teal underline">
              Sign in
            </Link>
          )}
        </div>
      )}
    </main>
  );
}
