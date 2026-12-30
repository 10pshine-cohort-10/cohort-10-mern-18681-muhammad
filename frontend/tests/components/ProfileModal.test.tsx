import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProfileModal } from "../../src/components/profile/ProfileModal";
import { AuthContext, type AuthContextValue } from "../../src/context/auth";

const createAuthValue = (
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue => ({
  user: {
    _id: "user-1",
    name: "Muhammad Usman",
    email: "usman@example.com",
  },
  isAuthenticated: true,
  isLoading: false,
  sessionError: null,
  logoutError: null,
  clearLogoutError: jest.fn(),
  login: jest.fn(),
  register: jest.fn(),
  logout: jest.fn().mockResolvedValue(undefined),
  logoutAll: jest.fn().mockResolvedValue(undefined),
  retrySession: jest.fn(),
  ...overrides,
});

function ModalHarness({ authValue }: { authValue: AuthContextValue }) {
  const [open, setOpen] = useState(false);
  return (
    <AuthContext.Provider value={authValue}>
      <button type="button" onClick={() => setOpen(true)}>
        Open Profile
      </button>
      {open && <ProfileModal onClose={() => setOpen(false)} />}
    </AuthContext.Provider>
  );
}

describe("ProfileModal", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("moves focus into dialog on open, traps Tab keys, and restores focus on Escape", async () => {
    try {
      const user = userEvent.setup();
      render(<ModalHarness authValue={createAuthValue()} />);

      const trigger = screen.getByRole("button", { name: "Open Profile" });
      await user.click(trigger);

      const closeBtn = screen.getByRole("button", {
        name: "Close profile dialog",
      });
      const signOutBtn = screen.getByRole("button", {
        name: "Sign Out (This Device)",
      });
      const signOutAllBtn = screen.getByRole("button", {
        name: "Sign Out All Devices",
      });

      expect(screen.getByText("Muhammad Usman")).toBeInTheDocument();
      expect(screen.getByText("usman@example.com")).toBeInTheDocument();
      expect(document.activeElement).toBe(closeBtn);

      await user.tab({ shift: true });
      expect(document.activeElement).toBe(signOutAllBtn);

      await user.tab();
      expect(document.activeElement).toBe(closeBtn);

      await user.tab();
      expect(document.activeElement).toBe(signOutBtn);

      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(document.activeElement).toBe(trigger);
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("triggers logout and logoutAll and handles rejected requests without crashing", async () => {
    try {
      const user = userEvent.setup();
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
      const logout = jest.fn().mockRejectedValueOnce(new Error("Offline"));
      const logoutAll = jest.fn().mockResolvedValueOnce(undefined);

      render(
        <AuthContext.Provider
          value={createAuthValue({ logout, logoutAll })}
        >
          <ProfileModal onClose={jest.fn()} />
        </AuthContext.Provider>,
      );

      await user.click(
        screen.getByRole("button", { name: "Sign Out (This Device)" }),
      );
      await waitFor(() => {
        expect(logout).toHaveBeenCalledTimes(1);
      });
      expect(warnSpy).toHaveBeenCalled();

      await user.click(
        screen.getByRole("button", { name: "Sign Out All Devices" }),
      );
      await waitFor(() => {
        expect(logoutAll).toHaveBeenCalledTimes(1);
      });
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });
});
