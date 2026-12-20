import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Optional compact fallback (e.g. for a 3D canvas that fails on old GPUs). */
  fallback?: ReactNode;
  /** Optional notification so the parent can switch to a non-failing presentation. */
  onError?: (error: Error) => void;
}

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // Hook point for an error-monitoring service; never log user document content here.
    console.error("UI error:", error.message, info.componentStack?.split("\n")[1]?.trim());
    this.props.onError?.(error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="text-titanium">Please reload the page. If the problem continues, contact kabilashr.01@gmail.com.</p>
        <button className="rounded-full border border-white/15 px-5 py-2 text-sm hover:bg-white/5" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}
