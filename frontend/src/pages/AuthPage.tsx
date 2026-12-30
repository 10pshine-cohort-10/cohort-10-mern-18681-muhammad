import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/auth";
import { useTheme } from "../context/theme";
import type { ApiErrorPayload } from "../types/auth.types";

type AuthMode = "login" | "register";

interface AuthPageProps {
  mode: AuthMode;
}

interface PasswordStrength {
  score: number;
  label: string;
  checks: {
    lengthAndBytes: boolean;
    upperAndLower: boolean;
    hasDigit: boolean;
    hasSpecial: boolean;
  };
}

const evaluatePasswordStrength = (password: string): PasswordStrength => {
  const utf8Bytes = new TextEncoder().encode(password).length;
  const checks = {
    lengthAndBytes:
      password.length >= 8 && password.length <= 30 && utf8Bytes <= 72,
    upperAndLower: /[a-z]/.test(password) && /[A-Z]/.test(password),
    hasDigit: /\d/.test(password),
    hasSpecial: /[@$!%*?&]/.test(password),
  };

  const score = Object.values(checks).filter(Boolean).length;
  const labels = ["Very weak", "Weak", "Fair", "Good", "Strong"];

  return {
    score,
    label: password.length === 0 ? "Enter a password" : labels[score],
    checks,
  };
};

const extractAuthErrorMessage = (error: unknown): string => {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const payload = error.response?.data;
    if (payload?.errors && payload.errors.length > 0) {
      return payload.errors[0];
    }
    if (payload?.message) {
      return payload.message;
    }
    if (!error.response) {
      return "Unable to reach the server. Please make sure the backend is running.";
    }
  }
  return "Something went wrong. Please try again.";
};

function BrandNibLogo() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id="flownoteNibGrad"
          x1="14"
          y1="2"
          x2="14"
          y2="26"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path
        d="M14 2.5L22.5 14.5L18.2 21.5H9.8L5.5 14.5L14 2.5Z"
        fill="url(#flownoteNibGrad)"
      />
      <path
        d="M14 2.5V13.2"
        stroke="#0B0D12"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="14" cy="14.2" r="1.7" fill="#0B0D12" />
      <rect
        x="9.5"
        y="23"
        width="9"
        height="2.4"
        rx="1.2"
        fill="url(#flownoteNibGrad)"
      />
    </svg>
  );
}

function SecurityShieldIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--accent-amber)"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
        fill="var(--accent-amber)"
        fillOpacity="0.14"
      />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

function EyeToggleIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <line x1="2" y1="2" x2="22" y2="22" />
      </svg>
    );
  }

  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function AuthHeroPanel() {
  return (
    <aside className="hidden lg:flex flex-col justify-between p-8 xl:p-10 border-r border-[var(--border-hairline)] obsidian-hero-glow">
      <div className="flex items-center gap-3">
        <BrandNibLogo />
        <span className="text-lg font-semibold tracking-tight">FlowNote</span>
      </div>

      <div className="max-w-md space-y-4">
        <p className="font-mono-code text-xs uppercase tracking-[0.2em] text-[var(--accent-amber)]">
          Deep Focus Workspace
        </p>
        <h1 className="font-serif-display text-4xl xl:text-5xl leading-[1.08] tracking-tight">
          Write without friction. Remember everything.
        </h1>
        <p className="text-sm leading-relaxed text-[var(--text-muted)]">
          A calm, high-speed notebook built for structured thinking, pinned
          priorities, and instant full-text recall.
        </p>
      </div>

      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 backdrop-blur-md shadow-[var(--shadow-card)] p-4 max-w-md">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 shrink-0">
            <SecurityShieldIcon />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              End-to-End Session Integrity
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Short-lived in-memory access tokens paired with HttpOnly refresh
              cookies keep your workspace safe from XSS theft.
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}

const getSegmentColor = (score: number, segment: number): string => {
  if (score < segment) {
    return "var(--border-hairline)";
  }
  return score === 4 ? "var(--text-success)" : "var(--accent-amber)";
};

const getSubmitButtonLabel = (
  isSubmitting: boolean,
  isRegister: boolean,
): string => {
  if (isSubmitting) {
    return isRegister ? "Creating account..." : "Signing in...";
  }
  return isRegister ? "Create Account" : "Sign In";
};

function PasswordStrengthMeter({ strength }: { strength: PasswordStrength }) {
  const rules = [
    { key: "len", label: "8-30c", met: strength.checks.lengthAndBytes },
    { key: "case", label: "A-z", met: strength.checks.upperAndLower },
    { key: "num", label: "0-9", met: strength.checks.hasDigit },
    { key: "sym", label: "@$!%*?&", met: strength.checks.hasSpecial },
  ];

  return (
    <div className="pt-1.5 space-y-1.5">
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className="h-1.5 rounded-full transition-colors"
            style={{
              backgroundColor: getSegmentColor(strength.score, segment),
            }}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-[var(--text-muted)] font-medium">
          Strength:{" "}
          <span
            style={{
              color:
                strength.score === 4
                  ? "var(--text-success)"
                  : "var(--text-primary)",
            }}
          >
            {strength.label}
          </span>
        </span>

        <div className="flex flex-wrap items-center gap-1 font-mono-code">
          {rules.map((rule) => (
            <span
              key={rule.key}
              className="px-1.5 py-0.5 rounded border text-[10px] transition-colors"
              style={{
                borderColor: rule.met
                  ? "var(--text-success)"
                  : "var(--border-hairline)",
                color: rule.met ? "var(--text-success)" : "var(--text-muted)",
              }}
            >
              {rule.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AuthPage({ mode }: AuthPageProps) {
  const isRegister = mode === "register";
  const navigate = useNavigate();
  const location = useLocation();
  const { login, register, logoutError, clearLogoutError } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const strength = evaluatePasswordStrength(password);

  const fromState = location.state as { from?: { pathname?: string } } | null;
  const redirectTarget = fromState?.from?.pathname || "/dashboard";

  const switchMode = (nextMode: AuthMode) => {
    setErrorMessage(null);
    clearLogoutError();
    void navigate(nextMode === "login" ? "/login" : "/register");
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    clearLogoutError();

    if (isRegister) {
      if (name.trim().length < 3) {
        setErrorMessage("Name must be at least 3 characters long.");
        return;
      }
      if (strength.score < 4) {
        setErrorMessage(
          "Password must be 8-30 chars (max 72 bytes) with uppercase, lowercase, number, and @$!%*?&.",
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (isRegister) {
        await register({ name: name.trim(), email: email.trim(), password });
      } else {
        await login({ email: email.trim(), password });
      }
      void navigate(redirectTarget, { replace: true });
    } catch (error) {
      setErrorMessage(extractAuthErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden grid lg:grid-cols-2 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <AuthHeroPanel />

      <main className="flex flex-col justify-between px-5 py-4 sm:px-8 sm:py-5 lg:overflow-y-auto">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="flex items-center gap-2 lg:hidden">
            <BrandNibLogo />
            <span className="font-semibold text-base tracking-tight">
              FlowNote
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] shadow-sm text-xs font-medium text-[var(--text-primary)] transition cursor-pointer"
          >
            {theme === "dark" ? "☀ Warm Paper" : "☾ Obsidian Dark"}
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-3">
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] p-6 space-y-4">
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isRegister}
                onClick={() => switchMode("login")}
                className={`py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  !isRegister
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isRegister}
                onClick={() => switchMode("register")}
                className={`py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  isRegister
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Create Account
              </button>
            </div>

            <div className="space-y-0.5">
              <h2 className="text-lg font-semibold tracking-tight">
                {isRegister ? "Create your workspace" : "Welcome back"}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {isRegister
                  ? "Start organizing thoughts in seconds."
                  : "Sign in to restore your synced notes."}
              </p>
            </div>

            {logoutError && !errorMessage && (
              <div
                role="status"
                className="rounded-lg border px-3 py-2 text-xs font-medium"
                style={{
                  borderColor: "var(--accent-amber)",
                  color: "var(--accent-amber)",
                }}
              >
                {logoutError}
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg border px-3 py-2 text-xs font-medium"
                style={{
                  backgroundColor: "var(--bg-danger)",
                  borderColor: "var(--border-danger)",
                  color: "var(--text-danger)",
                }}
              >
                {errorMessage}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
              {isRegister && (
                <div className="space-y-1">
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-medium text-[var(--text-muted)]"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    required
                    minLength={3}
                    maxLength={50}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Muhammad Usman"
                    className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent-amber)] focus:ring-2 focus:ring-[var(--accent-amber)]/25 transition"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent-amber)] focus:ring-2 focus:ring-[var(--accent-amber)]/25 transition"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      isRegister ? "new-password" : "current-password"
                    }
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg pl-3 pr-10 py-2 text-sm bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent-amber)] focus:ring-2 focus:ring-[var(--accent-amber)]/25 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition cursor-pointer"
                  >
                    <EyeToggleIcon visible={showPassword} />
                  </button>
                </div>

                {isRegister && <PasswordStrengthMeter strength={strength} />}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-[var(--accent-fg)] text-sm font-semibold transition cursor-pointer"
              >
                {getSubmitButtonLabel(isSubmitting, isRegister)}
              </button>
            </form>
          </div>
        </div>

        <p className="text-center text-[11px] text-[var(--text-muted)]">
          FlowNote &middot; Built for distraction-free knowledge work
        </p>
      </main>
    </div>
  );
}
