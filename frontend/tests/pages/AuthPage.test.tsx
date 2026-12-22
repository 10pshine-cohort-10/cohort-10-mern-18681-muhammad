import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext, type AuthContextValue } from "../../src/context/auth";
import { ThemeContext, type ThemeContextValue } from "../../src/context/theme";
import { AuthPage } from "../../src/pages/AuthPage";
import type { ApiErrorPayload } from "../../src/types/auth.types";

const createAuthValue = (
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  sessionError: null,
  logoutError: null,
  clearLogoutError: jest.fn(),
  login: jest.fn().mockResolvedValue(undefined),
  register: jest.fn().mockResolvedValue(undefined),
  logout: jest.fn().mockResolvedValue(undefined),
  logoutAll: jest.fn().mockResolvedValue(undefined),
  retrySession: jest.fn().mockResolvedValue(undefined),
  ...overrides,
});

const createThemeValue = (
  overrides: Partial<ThemeContextValue> = {},
): ThemeContextValue => ({
  theme: "dark",
  toggleTheme: jest.fn(),
  setTheme: jest.fn(),
  ...overrides,
});

const createAxiosAuthError = (
  status?: number,
  data?: ApiErrorPayload,
): AxiosError<ApiErrorPayload> => {
  const config = {} as InternalAxiosRequestConfig;
  if (status === undefined) {
    return new AxiosError<ApiErrorPayload>(
      "Network Error",
      "ERR_NETWORK",
      config,
    );
  }
  return new AxiosError<ApiErrorPayload>(
    data?.message ?? "Request failed",
    "ERR_BAD_RESPONSE",
    config,
    undefined,
    {
      data: data ?? { success: false, statusCode: status, message: "Error" },
      status,
      statusText: "Error",
      headers: {},
      config,
    },
  );
};

const renderAuthPage = (
  initialPath: "/login" | "/register",
  authValue: AuthContextValue,
  themeValue: ThemeContextValue = createThemeValue(),
): void => {
  render(
    <ThemeContext.Provider value={themeValue}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route path="/dashboard" element={<div>Dashboard Reached</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </ThemeContext.Provider>,
  );
};

describe("AuthPage", () => {
  it("switches tabs cleanly, clears logoutError, toggles theme, and reveals password", async () => {
    try {
      const user = userEvent.setup();
      const clearLogoutError = jest.fn();
      const toggleTheme = jest.fn();
      renderAuthPage(
        "/login",
        createAuthValue({
          logoutError: "Signed out locally.",
          clearLogoutError,
        }),
        createThemeValue({ theme: "dark", toggleTheme }),
      );

      expect(screen.getByRole("status")).toHaveTextContent("Signed out locally.");

      await user.click(
        screen.getByRole("button", { name: "Switch to light theme" }),
      );
      expect(toggleTheme).toHaveBeenCalledTimes(1);

      const passwordInput = screen.getByLabelText("Password");
      expect(passwordInput).toHaveAttribute("type", "password");
      await user.click(screen.getByRole("button", { name: "Show password" }));
      expect(passwordInput).toHaveAttribute("type", "text");

      await user.click(screen.getByRole("tab", { name: "Create Account" }));
      expect(clearLogoutError).toHaveBeenCalled();
      expect(screen.getByText("Create your workspace")).toBeInTheDocument();
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("enforces registration name, strength, and 72-byte password limits before submit", async () => {
    try {
      const user = userEvent.setup();
      const registerMock = jest.fn().mockResolvedValue(undefined);
      renderAuthPage("/register", createAuthValue({ register: registerMock }));

      const nameInput = screen.getByLabelText("Full Name");
      const emailInput = screen.getByLabelText("Email Address");
      const passwordInput = screen.getByLabelText("Password");
      const form = nameInput.closest("form") as HTMLFormElement;

      await user.type(nameInput, "Jo");
      await user.type(emailInput, "usman@example.com");
      await user.type(passwordInput, "Weak1!");
      fireEvent.submit(form);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Name must be at least 3 characters long.",
      );

      await user.clear(nameInput);
      await user.type(nameInput, "Muhammad Usman");

      // 26 UTF-16 units (<= 30) and 70 UTF-8 bytes (<= 72) passes validation
      fireEvent.change(passwordInput, {
        target: { value: `Aa1!${"界".repeat(22)}` },
      });
      expect(screen.getByText("Strong")).toBeInTheDocument();

      // 27 UTF-16 units (<= 30) and 73 UTF-8 bytes (> 72) fails only the byte limit
      fireEvent.change(passwordInput, {
        target: { value: `Aa1!${"界".repeat(23)}` },
      });
      fireEvent.submit(form);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Password must be 8-30 chars (max 72 bytes) with uppercase, lowercase, number, and @$!%*?&.",
      );
      expect(registerMock).not.toHaveBeenCalled();

      fireEvent.change(passwordInput, { target: { value: "StrongPass9!" } });
      expect(screen.getByText("Strong")).toBeInTheDocument();

      fireEvent.submit(form);
      await waitFor(() => {
        expect(registerMock).toHaveBeenCalledWith({
          name: "Muhammad Usman",
          email: "usman@example.com",
          password: "StrongPass9!",
        });
      });
      expect(await screen.findByText("Dashboard Reached")).toBeInTheDocument();
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("surfaces server 401/400 messages and offline errors during login", async () => {
    try {
      const user = userEvent.setup();
      const loginMock = jest
        .fn()
        .mockRejectedValueOnce(
          createAxiosAuthError(401, {
            success: false,
            statusCode: 401,
            message: "Invalid credentials",
          }),
        )
        .mockRejectedValueOnce(createAxiosAuthError(undefined))
        .mockResolvedValueOnce(undefined);

      renderAuthPage("/login", createAuthValue({ login: loginMock }));

      await user.type(screen.getByLabelText("Email Address"), "usman@example.com");
      await user.type(screen.getByLabelText("Password"), "WrongPass1!");
      await user.click(screen.getByRole("button", { name: "Sign In" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Invalid credentials",
      );

      await user.click(screen.getByRole("button", { name: "Sign In" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Unable to reach the server. Please make sure the backend is running.",
      );

      await user.click(screen.getByRole("button", { name: "Sign In" }));
      await waitFor(() => {
        expect(screen.getByText("Dashboard Reached")).toBeInTheDocument();
      });
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });
});
