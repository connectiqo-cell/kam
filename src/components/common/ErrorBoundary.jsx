import { Component } from "react";

/**
 * Catches render errors below it so one broken component shows a message
 * instead of unmounting the whole app (a blank/black screen).
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("UI error caught by ErrorBoundary:", error, info?.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="kam-page-loader" role="alert">
        <div className="kam-card p-4" style={{ maxWidth: 480 }}>
          <h2 className="h5 mb-2">Something went wrong</h2>
          <p className="text-muted small mb-3">Try again, or reload the page.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      </div>
    );
  }
}
