import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SearchToolbar } from "../../src/components/notes/SearchToolbar";

const createDefaultProps = () => ({
  search: "",
  onSearchChange: jest.fn(),
  sortBy: "updatedAt" as const,
  orderBy: "desc" as const,
  onSortByChange: jest.fn(),
  onToggleOrder: jest.fn(),
  selectedTag: "",
  onClearTag: jest.fn(),
  totalCount: 1,
  isArchived: false,
  onOpenMobileMenu: jest.fn(),
  isModalOpen: false,
});

describe("SearchToolbar", () => {
  it("enforces maxLength 100 and fires search updates cleanly", async () => {
    try {
      const user = userEvent.setup();
      const props = createDefaultProps();
      render(<SearchToolbar {...props} />);

      const searchInput = screen.getByRole("searchbox", { name: "Search notes" });
      expect(searchInput).toHaveAttribute("maxLength", "100");
      expect(screen.getByText("1 note")).toBeInTheDocument();

      await user.type(searchInput, "t");
      expect(props.onSearchChange).toHaveBeenCalledWith("t");
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("shows Clear search button when search is non-empty and clears on click", async () => {
    try {
      const user = userEvent.setup();
      const props = { ...createDefaultProps(), search: "react", totalCount: 3 };
      render(<SearchToolbar {...props} />);

      expect(screen.getByText("3 notes")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Clear search" }));
      expect(props.onSearchChange).toHaveBeenCalledWith("");
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("focuses searchbox on Ctrl+K unless a modal is open", () => {
    const props = createDefaultProps();
    const { rerender } = render(<SearchToolbar {...props} />);

    const searchInput = screen.getByRole("searchbox", { name: "Search notes" });
    expect(document.activeElement).not.toBe(searchInput);

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(document.activeElement).toBe(searchInput);

    searchInput.blur();
    rerender(<SearchToolbar {...props} isModalOpen />);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(document.activeElement).not.toBe(searchInput);
  });

  it("handles sorting controls, mobile drawer trigger, and tag clear chip", async () => {
    try {
      const user = userEvent.setup();
      const props = {
        ...createDefaultProps(),
        isArchived: true,
        selectedTag: "typescript",
        totalCount: 0,
      };
      render(<SearchToolbar {...props} />);

      expect(screen.getByText("Archived Notes")).toBeInTheDocument();
      await user.selectOptions(
        screen.getByLabelText("Sort notes by"),
        "title",
      );
      expect(props.onSortByChange).toHaveBeenCalledWith("title");

      await user.click(
        screen.getByRole("button", { name: "Sort direction: descending" }),
      );
      expect(props.onToggleOrder).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole("button", { name: "#typescript" }));
      expect(props.onClearTag).toHaveBeenCalledTimes(1);

      await user.click(
        screen.getByRole("button", { name: "Open navigation menu" }),
      );
      expect(props.onOpenMobileMenu).toHaveBeenCalledTimes(1);
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });
});
