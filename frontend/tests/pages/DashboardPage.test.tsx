import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { AuthContext, type AuthContextValue } from "../../src/context/auth";
import { ThemeContext, type ThemeContextValue } from "../../src/context/theme";
import { DashboardPage } from "../../src/pages/DashboardPage";
import { noteService } from "../../src/services/note.service";
import type { ApiErrorPayload } from "../../src/types/auth.types";
import type { NoteItem, PaginationMeta } from "../../src/types/note.types";

const pinnedNote: NoteItem = {
  _id: "note-pinned",
  userId: "user-1",
  title: "Pinned Sprint Plan",
  content: "<p>Important roadmap</p>",
  tags: ["arch", "react"],
  isPinned: true,
  isArchived: false,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-21T10:00:00.000Z",
};

const regularNote: NoteItem = {
  _id: "note-regular",
  userId: "user-1",
  title: "Daily Checklist",
  content: "<p>Finish tests</p>",
  tags: ["testing"],
  isPinned: false,
  isArchived: false,
  createdAt: "2026-12-20T09:00:00.000Z",
  updatedAt: "2026-12-21T09:00:00.000Z",
};

const singlePageMeta: PaginationMeta = {
  totalCount: 2,
  totalPages: 1,
  currentPage: 1,
  limit: 12,
  hasNextPage: false,
  hasPrevPage: false,
};

const createAuthValue = (): AuthContextValue => ({
  user: { _id: "user-1", name: "Muhammad Usman", email: "usman@example.com" },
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
});

const createThemeValue = (): ThemeContextValue => ({
  theme: "dark",
  toggleTheme: jest.fn(),
  setTheme: jest.fn(),
});

const renderDashboard = (): void => {
  render(
    <ThemeContext.Provider value={createThemeValue()}>
      <AuthContext.Provider value={createAuthValue()}>
        <DashboardPage />
      </AuthContext.Provider>
    </ThemeContext.Provider>,
  );
};

describe("DashboardPage", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("renders pinned and regular sections, debounces search, and filters by tag", async () => {
    try {
      jest.useFakeTimers();
      const getNotesSpy = jest.spyOn(noteService, "getNotes").mockResolvedValue({
        notes: [pinnedNote, regularNote],
        pagination: singlePageMeta,
      });

      renderDashboard();

      await waitFor(() => {
        expect(screen.getByText("Pinned Sprint Plan")).toBeInTheDocument();
      });
      expect(screen.getByText("Pinned (1)")).toBeInTheDocument();
      expect(screen.getByText("All Notes (1)")).toBeInTheDocument();
      expect(screen.getByText("Daily Checklist")).toBeInTheDocument();

      const searchBox = screen.getByRole("searchbox", { name: "Search notes" });
      fireEvent.change(searchBox, { target: { value: "arch" } });

      await act(async () => {
        try {
          jest.advanceTimersByTime(300);
          await Promise.resolve();
        } catch (error: unknown) {
          throw error instanceof Error ? error : new Error(String(error), { cause: error });
        }
      });

      expect(getNotesSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: "arch", page: 1 }),
        expect.any(AbortSignal),
      );

      fireEvent.click(screen.getByRole("button", { name: "#react" }));
      await waitFor(() => {
        expect(getNotesSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ tag: "react", page: 1 }),
          expect.any(AbortSignal),
        );
      });
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("supports creating notes, toggling pin/archive, and handling API retry banners", async () => {
    try {
      const user = userEvent.setup();
      const config = {} as InternalAxiosRequestConfig;
      const serverErr = new AxiosError<ApiErrorPayload>(
        "Server down",
        "ERR_BAD_RESPONSE",
        config,
        undefined,
        {
          data: { success: false, statusCode: 500, message: "Database timeout" },
          status: 500,
          statusText: "Error",
          headers: {},
          config,
        },
      );

      const getNotesSpy = jest
        .spyOn(noteService, "getNotes")
        .mockRejectedValueOnce(serverErr)
        .mockResolvedValue({
          notes: [pinnedNote, regularNote],
          pagination: singlePageMeta,
        });

      const createSpy = jest.spyOn(noteService, "createNote").mockResolvedValue({
        note: {
          ...regularNote,
          _id: "note-created",
          title: "Fresh Note",
          content: "<p>Created body</p>",
        },
      });
      const updateSpy = jest.spyOn(noteService, "updateNote").mockResolvedValue({
        note: { ...regularNote, isPinned: true },
      });

      renderDashboard();

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Database timeout",
      );
      await user.click(screen.getByRole("button", { name: "Retry" }));

      await waitFor(() => {
        expect(screen.getByText("Daily Checklist")).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "New Note" }));
      await user.type(screen.getByLabelText("Note Title"), "Fresh Note");
      const editorBox = screen.getByRole("textbox", { name: "Note Content" });
      editorBox.innerHTML = "<p>Created body</p>";
      fireEvent.input(editorBox);

      await user.click(screen.getByRole("button", { name: "Create Note" }));
      await waitFor(() => {
        expect(createSpy).toHaveBeenCalledWith({
          title: "Fresh Note",
          content: "<p>Created body</p>",
          tags: [],
          isPinned: false,
        });
      });

      await waitFor(() => {
        expect(getNotesSpy).toHaveBeenCalledTimes(3);
      });

      const callsBeforePin = getNotesSpy.mock.calls.length;
      const pinButtons = screen.getAllByRole("button", { name: "Pin note" });
      await user.click(pinButtons[0]);
      expect(updateSpy).toHaveBeenCalledWith("note-regular", { isPinned: true });
      await waitFor(() => {
        expect(getNotesSpy).toHaveBeenCalledTimes(callsBeforePin + 1);
      });
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("opens focus-trapped Delete modal, deletes note, and clamps page when totalPages shrinks", async () => {
    try {
      const user = userEvent.setup();
      const pageOneMeta: PaginationMeta = {
        totalCount: 13,
        totalPages: 2,
        currentPage: 1,
        limit: 12,
        hasNextPage: true,
        hasPrevPage: false,
      };
      const pageTwoMeta: PaginationMeta = {
        totalCount: 13,
        totalPages: 2,
        currentPage: 2,
        limit: 12,
        hasNextPage: false,
        hasPrevPage: true,
      };

      const getNotesSpy = jest
        .spyOn(noteService, "getNotes")
        .mockResolvedValueOnce({ notes: [pinnedNote], pagination: pageOneMeta })
        .mockResolvedValueOnce({ notes: [regularNote], pagination: pageTwoMeta })
        .mockResolvedValueOnce({ notes: [], pagination: { ...singlePageMeta, totalCount: 1, totalPages: 1 } })
        .mockResolvedValue({ notes: [pinnedNote], pagination: { ...singlePageMeta, totalCount: 1, totalPages: 1 } });

      const deleteSpy = jest
        .spyOn(noteService, "deleteNote")
        .mockResolvedValue({ success: true, message: "Deleted" });

      renderDashboard();

      await waitFor(() => {
        expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "Next" }));
      await waitFor(() => {
        expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "Delete note" }));
      const cancelBtn = screen.getByRole("button", { name: "Cancel" });
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(document.activeElement).toBe(cancelBtn);

      await user.tab();
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Delete Note" }),
      );
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Delete note" }));
      await user.click(screen.getByRole("button", { name: "Delete Note" }));

      await waitFor(() => {
        expect(deleteSpy).toHaveBeenCalledWith("note-regular");
      });

      await waitFor(() => {
        expect(getNotesSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ page: 1 }),
          expect.any(AbortSignal),
        );
      });
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });
});
