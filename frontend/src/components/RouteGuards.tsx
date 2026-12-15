import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/auth";

export function ProtectedRoute() {
  const { isAuthenticated, isLoading, sessionError, retrySession } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div
        role="status"
        className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-muted)] text-sm"
      >
        Restoring your workspace...
      </div>
    );
  }

  if (sessionError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] p-6">
        <div
          role="alert"
          className="max-w-sm w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] p-6 text-center space-y-4"
        >
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Connection Interrupted
          </h2>
          <p className="text-xs text-[var(--text-muted)]">{sessionError}</p>
          <button
            type="button"
            onClick={() => void retrySession()}
            className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-[var(--accent-fg)] text-sm font-semibold transition cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

export function PublicRoute() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div
        role="status"
        className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-muted)] text-sm"
      >
        Loading FlowNote...
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}