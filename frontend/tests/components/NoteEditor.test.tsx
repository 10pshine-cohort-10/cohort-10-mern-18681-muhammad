import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NoteEditor } from "../../src/components/notes/NoteEditor";
import type { NoteItem } from "../../src/types/note.types";

const sampleNote: NoteItem = {
  _id: "note-1",
  userId: "user-1",
  title: "Initial Heading",
  content: "<p>First line</p><p>Second line</p>",
  tags: ["react"],
  isPinned: false,
  isArchived: false,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-21T10:00:00.000Z",
};

const selectTextNode = (node: Node, start = 0, end = 0): void => {
  const selection = window.getSelection();
  if (!selection) {
    return;
  }
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  selection.removeAllRanges();
  selection.addRange(range);
};

describe("NoteEditor", () => {
  it("validates required title and non-empty sanitized content before saving", async () => {
    try {
      const user = userEvent.setup();
      const onSave = jest.fn().mockResolvedValue(undefined);

      render(
        <NoteEditor note={null} isSaving={false} onSave={onSave} onClose={jest.fn()} />,
      );

      const titleInput = screen.getByLabelText("Note Title");
      await user.type(titleInput, "   ");
      fireEvent.submit(titleInput.closest("form") as HTMLFormElement);
      expect(screen.getByRole("alert")).toHaveTextContent("Title is required.");

      await user.clear(titleInput);
      await user.type(titleInput, "Valid Title");
      fireEvent.submit(titleInput.closest("form") as HTMLFormElement);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Note content is required.",
      );
      expect(onSave).not.toHaveBeenCalled();
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("toggles H2 deterministically on only the active paragraph and keeps nested list items intact", async () => {
    try {
      const user = userEvent.setup();
      render(
        <NoteEditor
          note={{
            ...sampleNote,
            content: "<p>Intro line</p><ul><li>Direct item<ul><li>Nested item</li></ul></li><li>Keep me</li></ul>",
          }}
          isSaving={false}
          onSave={jest.fn().mockResolvedValue(undefined)}
          onClose={jest.fn()}
        />,
      );

      const editor = screen.getByRole("textbox", { name: "Note Content" });
      const introParagraph = editor.querySelector("p");
      expect(introParagraph?.firstChild).not.toBeNull();
      selectTextNode(introParagraph!.firstChild!, 1, 5);

      const h2Button = screen.getByRole("button", { name: "H2" });
      await user.click(h2Button);
      const headingEl = editor.querySelector("h2");
      expect(headingEl).toHaveTextContent("Intro line");
      const h2Selection = window.getSelection();
      expect(h2Selection?.toString()).toBe("ntro");
      expect(h2Selection?.getRangeAt(0).startOffset).toBe(1);
      expect(h2Selection?.getRangeAt(0).endOffset).toBe(5);

      selectTextNode(headingEl!.firstChild!, 3, 3);
      await user.click(h2Button);
      expect(editor.querySelector("h2")).toBeNull();
      const restoredParagraph = editor.querySelector("p");
      expect(restoredParagraph).toHaveTextContent("Intro line");
      const caretSelection = window.getSelection();
      expect(caretSelection?.isCollapsed).toBe(true);
      expect(caretSelection?.getRangeAt(0).startOffset).toBe(3);
      expect(caretSelection?.getRangeAt(0).endOffset).toBe(3);

      const directLiText = editor.querySelector("ul > li")?.firstChild;
      expect(directLiText).not.toBeNull();
      selectTextNode(directLiText!, 0, 6);
      await user.click(h2Button);

      expect(editor.querySelector("h2")).toHaveTextContent("Direct item");
      const allListItems = Array.from(editor.querySelectorAll("ul li"));
      expect(
        allListItems.some((item) => item.textContent?.includes("Nested item")),
      ).toBe(true);
      const topListItems = Array.from(editor.querySelectorAll("ul > li"));
      expect(
        topListItems.some((item) => item.textContent?.includes("Keep me")),
      ).toBe(true);
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("validates http/https URLs in the inline Link bar and inserts anchor links cleanly", async () => {
    try {
      const user = userEvent.setup();
      render(
        <NoteEditor
          note={sampleNote}
          isSaving={false}
          onSave={jest.fn().mockResolvedValue(undefined)}
          onClose={jest.fn()}
        />,
      );

      const editor = screen.getByRole("textbox", { name: "Note Content" });
      const firstText = editor.querySelector("p")?.firstChild;
      selectTextNode(firstText!, 5, 5);

      await user.click(screen.getByRole("button", { name: "Link" }));
      const urlInput = screen.getByLabelText("Link URL");
      await user.clear(urlInput);
      await user.type(urlInput, "javascript:alert(1)");
      await user.click(screen.getByRole("button", { name: "Apply" }));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Links must start with http:// or https://",
      );

      await user.clear(urlInput);
      await user.type(urlInput, "https://flownote.dev");
      await user.click(screen.getByRole("button", { name: "Apply" }));

      const insertedLink = screen.getByRole("link", {
        name: "https://flownote.dev",
      });
      expect(insertedLink).toHaveAttribute("href", "https://flownote.dev");
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("enforces tag limits, reconciles external pin changes, sanitizes XSS, and handles save errors", async () => {
    try {
      const user = userEvent.setup();
      const onSave = jest
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error("Save failed"));

      const { rerender } = render(
        <NoteEditor
          note={{ ...sampleNote, tags: ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9"] }}
          isSaving={false}
          onSave={onSave}
          onClose={jest.fn()}
        />,
      );

      rerender(
        <NoteEditor
          note={{
            ...sampleNote,
            tags: ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9"],
            isPinned: true,
          }}
          isSaving={false}
          onSave={onSave}
          onClose={jest.fn()}
        />,
      );

      expect(screen.getByRole("button", { name: "Pinned" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      const tagInput = screen.getByLabelText(/Tags/i);
      await user.type(tagInput, `${"x".repeat(31)}{Enter}`);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Each tag cannot exceed 30 characters.",
      );

      await user.clear(tagInput);
      await user.type(tagInput, "T10{Enter}");
      expect(screen.getByText("#t10")).toBeInTheDocument();

      await user.type(tagInput, "t11{Enter}");
      expect(screen.getByRole("alert")).toHaveTextContent(
        "A note can have at most 10 tags.",
      );

      const editor = screen.getByRole("textbox", { name: "Note Content" });
      editor.innerHTML = "<p>Clean body</p><script>bad()</script>";
      fireEvent.input(editor);

      await user.click(screen.getByRole("button", { name: "Save Changes" }));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith(
          {
            title: "Initial Heading",
            content: "<p>Clean body</p>",
            tags: ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9", "t10"],
          },
          "note-1",
        );
      });
      expect(screen.getByText("Saved")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Pinned" }));
      await user.click(screen.getByRole("button", { name: "Save Changes" }));
      await waitFor(() => {
        expect(screen.getByRole("alert")).toHaveTextContent("Save failed");
      });
      expect(onSave).toHaveBeenLastCalledWith(
        expect.objectContaining({ isPinned: false }),
        "note-1",
      );
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("initializes empty editor paragraph on focus, handles link fallback, and blocks >50k content", async () => {
    const origExec = document.execCommand;
    const origQueryState = document.queryCommandState;
    try {
      const user = userEvent.setup();
      document.execCommand = jest.fn().mockReturnValue(true);
      document.queryCommandState = jest.fn().mockImplementation((cmd: string) => {
        if (cmd === "italic") {
          throw new Error("unsupported");
        }
        return cmd === "bold";
      });

      render(
        <NoteEditor
          note={null}
          isSaving={false}
          onSave={jest.fn().mockResolvedValue(undefined)}
          onClose={jest.fn()}
        />,
      );

      const titleInput = screen.getByLabelText("Note Title");
      await user.type(titleInput, "Edge Cases");

      const editor = screen.getByRole("textbox", { name: "Note Content" });
      editor.innerHTML = "";
      fireEvent.focus(editor);
      expect(editor.innerHTML).toContain("<p><br></p>");

      window.getSelection()?.removeAllRanges();
      await user.click(screen.getByRole("button", { name: "Link" }));
      const urlInput = screen.getByLabelText("Link URL");
      await user.clear(urlInput);
      await user.type(urlInput, "https://example.com");
      await user.click(screen.getByRole("button", { name: "Apply" }));
      expect(document.execCommand).toHaveBeenCalledWith(
        "createLink",
        false,
        "https://example.com",
      );

      editor.innerHTML = `<p>${"a".repeat(50001)}</p>`;
      fireEvent.input(editor);
      await user.click(screen.getByRole("button", { name: "Create Note" }));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Content cannot exceed 50,000 characters.",
      );
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    } finally {
      document.execCommand = origExec;
      document.queryCommandState = origQueryState;
    }
  });
});
