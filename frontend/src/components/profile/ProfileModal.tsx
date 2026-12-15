import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/auth";
import { CloseIcon } from "../ui/Icons";

interface ProfileModalProps {
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

export function ProfileModal({ onClose }: ProfileModalProps) {
  const { user, logout, logoutAll } = useAuth();
  const [busyAction, setBusyAction] = useState<"logout" | "logoutAll" | null>(
    null,
  );
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeButtonRef.current?.focus();

    return () => {
      previouslyFocused?.focus();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (busyAction === null) {
          onClose();
        }
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !dialogRef.current.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !dialogRef.current.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, busyAction]);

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
        ref={dialogRef}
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
            ref={closeButtonRef}
            type="button"
            disabled={busyAction !== null}
            onClick={onClose}
            aria-label="Close profile dialog"
            className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50 cursor-pointer"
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
          Manage your active session. Sign out on all devices if you left
          FlowNote open on another computer.
        </p>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleLogout()}
            className="w-full py-2.5 px-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-input)] disabled:opacity-60 text-[var(--text-primary)] text-xs font-medium transition cursor-pointer"
          >
            {busyAction === "logout"
              ? "Signing out..."
              : "Sign Out (This Device)"}
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleLogoutAll()}
            className="w-full py-2.5 px-4 rounded-lg border border-[var(--border-hairline)] bg-transparent hover:bg-red-600 hover:border-red-600 hover:text-white disabled:opacity-60 text-[var(--text-danger)] text-xs font-medium transition cursor-pointer"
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
