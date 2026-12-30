import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NoteCard } from "../../src/components/notes/NoteCard";
import type { NoteItem } from "../../src/types/note.types";

const baseNote: NoteItem = {
  _id: "note-1",
  userId: "user-1",
  title: "Architecture Specs",
  content: '<h2>Core Plan</h2><p>Safe text</p><script>window.__xss=1</script><img src="x" onerror="alert(1)" />',
  tags: ["react", "ts", "mern", "security", "jest"],
  isPinned: false,
  isArchived: false,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-21T10:00:00.000Z",
};

describe("NoteCard", () => {
  it("sanitizes unsafe HTML payloads while keeping safe rich tags and truncating extra tags", () => {
    render(
      <NoteCard
        note={baseNote}
        isSelected={false}
        isBusy={false}
        onSelect={jest.fn()}
        onTogglePin={jest.fn()}
        onToggleArchive={jest.fn()}
        onDelete={jest.fn()}
      />,
    );

    expect(screen.getByText("Architecture Specs")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Core Plan" })).toBeInTheDocument();
    expect(screen.getByText("Safe text")).toBeInTheDocument();
    expect(document.querySelector("script")).toBeNull();
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByText("#react")).toBeInTheDocument();
    expect(screen.getByText("+1")).toBeInTheDocument();
  });

  it("renders 'Empty note' when sanitized HTML has only whitespace or non-breaking spaces", () => {
    render(
      <NoteCard
        note={{ ...baseNote, content: "<p>&nbsp;&nbsp;</p>" }}
        isSelected={false}
        isBusy={false}
        onSelect={jest.fn()}
        onTogglePin={jest.fn()}
        onToggleArchive={jest.fn()}
        onDelete={jest.fn()}
      />,
    );

    expect(screen.getByText("Empty note")).toBeInTheDocument();
  });

  it("invokes card selection and action handlers without propagating button clicks", async () => {
    try {
      const user = userEvent.setup();
      const onSelect = jest.fn();
      const onTogglePin = jest.fn();
      const onToggleArchive = jest.fn();
      const onDelete = jest.fn();

      render(
        <NoteCard
          note={baseNote}
          isSelected
          isBusy={false}
          onSelect={onSelect}
          onTogglePin={onTogglePin}
          onToggleArchive={onToggleArchive}
          onDelete={onDelete}
        />,
      );

      await user.click(screen.getByRole("button", { name: "Pin note" }));
      expect(onTogglePin).toHaveBeenCalledWith(baseNote);
      expect(onSelect).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: "Archive note" }));
      expect(onToggleArchive).toHaveBeenCalledWith(baseNote);

      await user.click(screen.getByRole("button", { name: "Delete note" }));
      expect(onDelete).toHaveBeenCalledWith(baseNote);

      await user.click(screen.getByText("Architecture Specs"));
      expect(onSelect).toHaveBeenCalledWith(baseNote);
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("disables mutation buttons while note is busy", () => {
    render(
      <NoteCard
        note={{ ...baseNote, isPinned: true, isArchived: true }}
        isSelected={false}
        isBusy
        onSelect={jest.fn()}
        onTogglePin={jest.fn()}
        onToggleArchive={jest.fn()}
        onDelete={jest.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Unpin note" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Restore from archive" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete note" })).toBeDisabled();
  });
});
