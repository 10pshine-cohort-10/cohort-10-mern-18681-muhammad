import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ProtectedRoute, PublicRoute } from "../../src/components/RouteGuards";
import { AuthContext, type AuthContextValue } from "../../src/context/auth";
import type { User } from "../../src/types/auth.types";

const mockUser: User = {
  _id: "user-1",
  name: "Muhammad Usman",
  email: "usman@example.com",
};

const createAuthValue = (
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  sessionError: null,
  logoutError: null,
  clearLogoutError: jest.fn(),
  login: jest.fn(),
  register: jest.fn(),
  logout: jest.fn(),
  logoutAll: jest.fn(),
  retrySession: jest.fn().mockResolvedValue(undefined),
  ...overrides,
});

const renderRoutes = (
  initialEntries: string[],
  authValue: AuthContextValue,
): void => {
  render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route element={<PublicRoute />}>
            <Route path="/login" element={<div>Login View</div>} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<div>Dashboard View</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
};

describe("RouteGuards", () => {
  it("renders loading status on ProtectedRoute while restoring session", (): void => {
    renderRoutes(["/dashboard"], createAuthValue({ isLoading: true }));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Restoring your workspace...",
    );
  });

  it("shows Connection Interrupted and retries session on error", async () => {
    try {
      const user = userEvent.setup();
      const retrySession = jest.fn().mockResolvedValue(undefined);
      renderRoutes(
        ["/dashboard"],
        createAuthValue({
          sessionError: "Unable to reach the server.",
          retrySession,
        }),
      );

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Connection Interrupted",
      );
      await user.click(screen.getByRole("button", { name: "Retry Connection" }));
      expect(retrySession).toHaveBeenCalledTimes(1);
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error));
    }
  });

  it("redirects unauthenticated users from /dashboard to /login", (): void => {
    renderRoutes(["/dashboard"], createAuthValue({ isAuthenticated: false }));
    expect(screen.getByText("Login View")).toBeInTheDocument();
  });

  it("renders protected route content when authenticated", (): void => {
    renderRoutes(
      ["/dashboard"],
      createAuthValue({ user: mockUser, isAuthenticated: true }),
    );
    expect(screen.getByText("Dashboard View")).toBeInTheDocument();
  });

  it("shows PublicRoute loading indicator and redirects authenticated users to /dashboard", (): void => {
    const { rerender } = render(
      <AuthContext.Provider value={createAuthValue({ isLoading: true })}>
        <MemoryRouter initialEntries={["/login"]}>
          <Routes>
            <Route element={<PublicRoute />}>
              <Route path="/login" element={<div>Login View</div>} />
            </Route>
            <Route path="/dashboard" element={<div>Dashboard View</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Loading FlowNote...");

    rerender(
      <AuthContext.Provider
        value={createAuthValue({ user: mockUser, isAuthenticated: true })}
      >
        <MemoryRouter initialEntries={["/login"]}>
          <Routes>
            <Route element={<PublicRoute />}>
              <Route path="/login" element={<div>Login View</div>} />
            </Route>
            <Route path="/dashboard" element={<div>Dashboard View</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByText("Dashboard View")).toBeInTheDocument();
  });
});
