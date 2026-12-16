import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <main className="space-y-2">
      <h1 className="text-[22px] font-semibold">Page not found</h1>
      <p className="text-sm text-text-2">There is no page at this address.</p>
      <Link to="/balance" className="text-sm font-medium text-teal underline">
        Go to Balance a line
      </Link>
    </main>
  );
}
