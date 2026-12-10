import { useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute, PublicRoute } from "./components/RouteGuards";
import { useAuth } from "./context/auth";
import { useTheme } from "./context/theme";
import { AuthPage } from "./pages/AuthPage";

function DashboardShell() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async (): Promise<void> => {
    setIsSigningOut(true);
    try {
      await logout();
    } catch (error) {
      console.warn("Server logout failed; cleared local session:", error);
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] p-8">
      <div className="max-w-3xl mx-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">
              Welcome, {user?.name ?? "Writer"}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">{user?.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-medium cursor-pointer"
            >
              {theme === "dark" ? "☀ Light" : "☾ Dark"}
            </button>
            <button
              type="button"
              disabled={isSigningOut}
              onClick={() => void handleSignOut()}
              className="px-4 py-2 rounded-lg bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-[var(--accent-fg)] text-xs font-semibold transition cursor-pointer"
            >
              {isSigningOut ? "Signing Out..." : "Sign Out"}
            </button>
          </div>
        </div>
        <p className="text-sm text-[var(--text-muted)]">
          Session authenticated. The Bento Notes Dashboard &amp; Rich Editor
          will arrive in the next PR.
        </p>
      </div>
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<PublicRoute />}>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardShell />} />
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default App;