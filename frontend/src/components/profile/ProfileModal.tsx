import { useEffect, useState } from "react";
import { useAuth } from "../../context/auth";
import { CloseIcon } from "../ui/Icons";

interface ProfileModalProps {
  onClose: () => void;
}

export function ProfileModal({ onClose }: ProfileModalProps) {
  const { user, logout, logoutAll } = useAuth();
  const [busyAction, setBusyAction] = useState<"logout" | "logoutAll" | null>(
    null,
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const handleLogout = async (): Promise<void> => {
    setBusyAction("logout");
    try {
      await logout();
    } catch (error) {
      console.warn("Server logout failed; cleared local session:", error);
    } finally {
      setBusyAction(null);
    }
  };

  const handleLogoutAll = async (): Promise<void> => {
    setBusyAction("logoutAll");
    try {
      await logoutAll();
    } catch (error) {
      console.warn("Server logout-all failed; cleared local session:", error);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2
            id="profile-modal-title"
            className="text-lg font-semibold tracking-tight text-[var(--text-primary)]"
          >
            Account &amp; Sessions
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile dialog"
            className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] p-4 space-y-1.5">
          <p className="font-mono-code text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            Signed in as
          </p>
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {user?.name ?? "Writer"}
          </p>
          <p className="text-xs text-[var(--text-muted)]">{user?.email}</p>
        </div>

        <p className="text-xs leading-relaxed text-[var(--text-muted)]">
          Your session uses short-lived in-memory access tokens backed by
          HttpOnly refresh cookies. Use &ldquo;Sign Out All Devices&rdquo; if
          you signed in on a shared machine.
        </p>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleLogout()}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] disabled:opacity-60 text-[var(--accent-fg)] text-xs font-semibold transition cursor-pointer"
          >
            {busyAction === "logout" ? "Signing out..." : "Sign Out (This Device)"}
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleLogoutAll()}
            className="w-full py-2.5 px-4 rounded-xl border text-xs font-semibold transition cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: "var(--bg-danger)",
              borderColor: "var(--border-danger)",
              color: "var(--text-danger)",
            }}
          >
            {busyAction === "logoutAll"
              ? "Revoking all sessions..."
              : "Sign Out All Devices"}
          </button>
        </div>
      </div>
    </div>
  );
}