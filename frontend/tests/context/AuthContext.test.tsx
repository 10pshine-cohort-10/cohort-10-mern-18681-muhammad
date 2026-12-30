import { StrictMode, type ReactElement } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { AuthProvider } from "../../src/context/AuthContext";
import { useAuth } from "../../src/context/auth";
import {
  authService,
  bumpAuthGeneration,
  getAccessToken,
  setAccessToken,
} from "../../src/services/api";
import type { RefreshResponse, User } from "../../src/types/auth.types";

const mockUser: User = {
  _id: "user-1",
  name: "Muhammad Usman",
  email: "usman@example.com",
};

const createServerError = (status: number): AxiosError => {
  const config = {} as InternalAxiosRequestConfig;
  return new AxiosError("Request failed", "ERR_BAD_RESPONSE", config, undefined, {
    data: { message: "Unavailable" },
    status,
    statusText: "Error",
    headers: {},
    config,
  });
};

function AuthProbe(): ReactElement {
  const {
    user,
    isAuthenticated,
    isLoading,
    sessionError,
    logoutError,
    clearLogoutError,
    login,
    register,
    logout,
    logoutAll,
    retrySession,
  } = useAuth();

  return (
    <div>
      <span data-testid="loading">{String(isLoading)}</span>
      <span data-testid="authenticated">{String(isAuthenticated)}</span>
      <span data-testid="email">{user?.email ?? "none"}</span>
      <span data-testid="session-error">{sessionError ?? "none"}</span>
      <span data-testid="logout-error">{logoutError ?? "none"}</span>

      <button
        type="button"
        onClick={() =>
          void login({ email: mockUser.email, password: "Password123!" })
        }
      >
        Trigger Login
      </button>
      <button
        type="button"
        onClick={() =>
          void register({
            name: mockUser.name,
            email: mockUser.email,
            password: "Password123!",
          })
        }
      >
        Trigger Register
      </button>
      <button
        type="button"
        onClick={() => {
          void logout().catch(() => {});
        }}
      >
        Trigger Logout
      </button>
      <button
        type="button"
        onClick={() => {
          void logoutAll().catch(() => {});
        }}
      >
        Trigger Logout All
      </button>
      <button type="button" onClick={clearLogoutError}>
        Clear Logout Error
      </button>
      <button type="button" onClick={() => void retrySession()}>
        Retry Session
      </button>
    </div>
  );
}

describe("AuthContext", () => {
  beforeEach(() => {
    bumpAuthGeneration();
    setAccessToken(null);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("throws clear error when useAuth is called outside AuthProvider", () => {
    const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<AuthProbe />)).toThrow(
      "useAuth must be used within an AuthProvider",
    );
    consoleSpy.mockRestore();
  });

  it("restores authenticated session silently on boot and deduplicates StrictMode runs", async () => {
    try {
      const refreshSpy = jest.spyOn(authService, "refresh").mockResolvedValue({
        success: true,
        message: "Refreshed",
        accessToken: "boot-jwt",
      });
      const getMeSpy = jest.spyOn(authService, "getMe").mockResolvedValue({
        success: true,
        data: { user: mockUser },
      });

      render(
        <StrictMode>
          <AuthProvider>
            <AuthProbe />
          </AuthProvider>
        </StrictMode>,
      );

      await waitFor(() => {
        expect(screen.getByTestId("loading")).toHaveTextContent("false");
      });

      expect(refreshSpy).toHaveBeenCalledTimes(1);
      expect(getMeSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("authenticated")).toHaveTextContent("true");
      expect(screen.getByTestId("email")).toHaveTextContent(mockUser.email);
      expect(getAccessToken()).toBe("boot-jwt");
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("surfaces retryable sessionError on 503 boot failure and recovers on retrySession", async () => {
    try {
      const user = userEvent.setup();
      jest
        .spyOn(authService, "refresh")
        .mockRejectedValueOnce(createServerError(503))
        .mockResolvedValueOnce({
          success: true,
          message: "Recovered",
          accessToken: "recovered-jwt",
        });
      jest.spyOn(authService, "getMe").mockResolvedValueOnce({
        success: true,
        data: { user: mockUser },
      });

      render(
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId("loading")).toHaveTextContent("false");
      });

      expect(screen.getByTestId("authenticated")).toHaveTextContent("false");
      expect(screen.getByTestId("session-error")).toHaveTextContent(
        "Unable to reach the server. Please check your connection and retry.",
      );

      await user.click(screen.getByRole("button", { name: "Retry Session" }));

      await waitFor(() => {
        expect(screen.getByTestId("authenticated")).toHaveTextContent("true");
      });
      expect(screen.getByTestId("session-error")).toHaveTextContent("none");
      expect(screen.getByTestId("email")).toHaveTextContent(mockUser.email);
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("prevents a failing stale restoration from clearing a newer login token", async () => {
    try {
      const user = userEvent.setup();
      let rejectRestore: (err: unknown) => void = () => {};
      const deferredRestore = new Promise<RefreshResponse>((_resolve, reject) => {
        rejectRestore = reject;
      });

      jest.spyOn(authService, "refresh").mockReturnValueOnce(deferredRestore);
      jest.spyOn(authService, "login").mockImplementationOnce(() => {
        bumpAuthGeneration();
        setAccessToken("fresh-login-jwt");
        return Promise.resolve({
          success: true,
          message: "Logged in",
          user: mockUser,
          accessToken: "fresh-login-jwt",
        });
      });

      render(
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>,
      );

      await user.click(screen.getByRole("button", { name: "Trigger Login" }));
      expect(screen.getByTestId("authenticated")).toHaveTextContent("true");
      expect(getAccessToken()).toBe("fresh-login-jwt");

      await act(async () => {
        try {
          rejectRestore(createServerError(503));
          await Promise.resolve();
        } catch (error: unknown) {
          throw error instanceof Error ? error : new Error(String(error), { cause: error });
        }
      });

      expect(getAccessToken()).toBe("fresh-login-jwt");
      expect(screen.getByTestId("authenticated")).toHaveTextContent("true");
      expect(screen.getByTestId("session-error")).toHaveTextContent("none");
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("clears client user in finally and surfaces logoutError when logout or logoutAll fails", async () => {
    try {
      const user = userEvent.setup();
      jest.spyOn(authService, "refresh").mockResolvedValue({
        success: true,
        message: "OK",
        accessToken: "active-jwt",
      });
      jest.spyOn(authService, "getMe").mockResolvedValue({
        success: true,
        data: { user: mockUser },
      });
      jest
        .spyOn(authService, "logout")
        .mockRejectedValueOnce(new Error("Logout network fail"));
      jest
        .spyOn(authService, "logoutAll")
        .mockRejectedValueOnce(new Error("LogoutAll network fail"));
      jest.spyOn(authService, "register").mockResolvedValue({
        success: true,
        message: "Registered",
        user: mockUser,
        accessToken: "reg-jwt",
      });

      render(
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId("authenticated")).toHaveTextContent("true");
      });

      await user.click(screen.getByRole("button", { name: "Trigger Logout" }));
      expect(screen.getByTestId("authenticated")).toHaveTextContent("false");
      expect(screen.getByTestId("logout-error")).toHaveTextContent(
        "Signed out on this device, but server session revocation could not be confirmed.",
      );

      await user.click(screen.getByRole("button", { name: "Clear Logout Error" }));
      expect(screen.getByTestId("logout-error")).toHaveTextContent("none");

      await user.click(screen.getByRole("button", { name: "Trigger Register" }));
      expect(screen.getByTestId("authenticated")).toHaveTextContent("true");

      await user.click(screen.getByRole("button", { name: "Trigger Logout All" }));
      expect(screen.getByTestId("authenticated")).toHaveTextContent("false");
      expect(screen.getByTestId("logout-error")).toHaveTextContent(
        "Signed out on this device, but revoking all server sessions could not be confirmed.",
      );
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });
});
