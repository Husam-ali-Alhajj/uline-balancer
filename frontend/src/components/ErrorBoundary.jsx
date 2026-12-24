import { Component } from "react";
import { Link } from "react-router-dom";

// Safety net around the routes: a render error shows a message instead of a blank page.
// resetKey (the current path) clears the error when the route changes.
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Page render error:", error, info?.componentStack);
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="max-w-2xl space-y-3 rounded border border-red-300 bg-red-50 p-4 text-red-800" role="alert">
        <p className="font-semibold">Something went wrong on this page.</p>
        <div className="flex items-center gap-4">
          {/* Also clears the error when the error page is the Dashboard itself (the path does not change). */}
          <Link to="/" className="text-sm underline" onClick={() => this.setState({ error: null })}>
            Back to the Dashboard
          </Link>
          <button
            className="rounded border border-red-400 px-3 py-1 text-sm"
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
        </div>
      </div>
    );
  }
}
