import { Component } from "react";
import Button from "./ui/Button.jsx";
import Message from "./ui/Message.jsx";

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
      <Message
        tone="error"
        title="Something went wrong on this page"
        className="max-w-2xl"
        actions={
          <>
            <Button variant="primary" onClick={() => window.location.reload()}>Reload the page</Button>
            {/* Also clears the error when the error page is the Dashboard itself (the path does not change). */}
            <Button to="/" onClick={() => this.setState({ error: null })}>Back to the Dashboard</Button>
          </>
        }
      >
        Reload the page, or go back to the Dashboard.
      </Message>
    );
  }
}
