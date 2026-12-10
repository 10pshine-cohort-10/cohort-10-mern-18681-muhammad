import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import DOMPurify from "dompurify";
import type {
  CreateNotePayload,
  NoteItem,
  UpdateNotePayload,
} from "../../types/note.types";
import { CheckIcon, CloseIcon, PinIcon, PlusIcon } from "../ui/Icons";

interface NoteEditorProps {
  note: NoteItem | null;
  isSaving: boolean;
  onSave: (
    payload: CreateNotePayload | UpdateNotePayload,
    noteId?: string,
  ) => Promise<void>;
  onClose: () => void;
}

const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 30;

const EDITOR_SANITIZE_CONFIG = {
  ALLOWED_TAGS: [
    "h1",
    "h2",
    "h3",
    "p",
    "br",
    "hr",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "ul",
    "ol",
    "li",
    "blockquote",
    "code",
    "pre",
    "a",
    "div",
  ],
  ALLOWED_ATTR: ["href", "target", "rel"],
};

export function NoteEditor({
  note,
  isSaving,
  onSave,
  onClose,
}: NoteEditorProps) {
  const isEditing = Boolean(note);
  const [title, setTitle] = useState(note?.title ?? "");
  const [tags, setTags] = useState<string[]>(note?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [isPinned, setIsPinned] = useState(note?.isPinned ?? false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  const editorRef = useRef<HTMLDivElement>(null);
  const htmlContentRef = useRef<string>(
    DOMPurify.sanitize(note?.content ?? "", EDITOR_SANITIZE_CONFIG),
  );

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = htmlContentRef.current;
    }
  }, []);

  const syncEditorContent = () => {
    if (editorRef.current) {
      htmlContentRef.current = editorRef.current.innerHTML;
    }
  };

  const applyFormat = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncEditorContent();
  };

  const handleInsertLink = () => {
    const rawUrl = window.prompt("Enter link URL (https://...)");
    if (!rawUrl) {
      return;
    }
    const trimmed = rawUrl.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      setErrorMessage("Links must start with http:// or https://");
      return;
    }
    setErrorMessage(null);
    applyFormat("createLink", trimmed);
  };

  const addTag = () => {
    const normalized = tagInput.trim().toLowerCase();
    if (!normalized) {
      return;
    }
    if (normalized.length > MAX_TAG_LENGTH) {
      setErrorMessage(`Each tag cannot exceed ${MAX_TAG_LENGTH} characters.`);
      return;
    }
    if (tags.length >= MAX_TAGS) {
      setErrorMessage(`A note can have at most ${MAX_TAGS} tags.`);
      return;
    }
    if (!tags.includes(normalized)) {
      setTags((prev) => [...prev, normalized]);
    }
    setTagInput("");
    setErrorMessage(null);
  };

  const handleTagKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag();
    }
  };

  const removeTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSavedToast(false);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMessage("Title is required.");
      return;
    }

    syncEditorContent();
    const sanitizedHtml = DOMPurify.sanitize(
      htmlContentRef.current,
      EDITOR_SANITIZE_CONFIG,
    );
    const plainCheck = DOMPurify.sanitize(sanitizedHtml, { ALLOWED_TAGS: [] })
      .replace(/\s+/g, " ")
      .trim();

    if (!plainCheck) {
      setErrorMessage("Note content is required.");
      return;
    }

    if (sanitizedHtml.length > 50000) {
      setErrorMessage("Content cannot exceed 50,000 characters.");
      return;
    }

    try {
      await onSave(
        {
          title: trimmedTitle,
          content: sanitizedHtml,
          tags,
          isPinned,
        },
        note?._id,
      );
      setSavedToast(true);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to save note.",
      );
    }
  };

  return (
    <section
      aria-label={isEditing ? "Edit note" : "Create note"}
      className="flex flex-col h-full bg-[var(--bg-surface)] border-l border-[var(--border-hairline)]"
    >
      <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-mono-code text-xs uppercase tracking-wider text-[var(--text-muted)]">
            {isEditing ? "Editing Note" : "New Note"}
          </span>
          {savedToast && (
            <span
              className="inline-flex items-center gap-1 text-xs font-medium"
              style={{ color: "var(--text-success)" }}
            >
              <CheckIcon />
              Saved
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPinned((prev) => !prev)}
            aria-pressed={isPinned}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
              isPinned
                ? "border-[var(--accent-amber)] bg-[var(--accent-amber)]/15 text-[var(--accent-amber)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <PinIcon filled={isPinned} className="w-3.5 h-3.5" />
            <span>{isPinned ? "Pinned" : "Pin"}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition cursor-pointer"
          >
            <CloseIcon />
          </button>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex-1 flex flex-col overflow-hidden"
      >
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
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

          <div>
            <label htmlFor="note-title" className="sr-only">
              Note Title
            </label>
            <input
              id="note-title"
              type="text"
              maxLength={100}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title..."
              className="w-full bg-transparent text-xl font-semibold tracking-tight text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/50 focus:outline-none"
            />
          </div>

          <div
            role="toolbar"
            aria-label="Rich text formatting"
            className="flex flex-wrap items-center gap-1 p-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]"
          >
            <button
              type="button"
              onClick={() => applyFormat("formatBlock", "H2")}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold hover:bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
            >
              H2
            </button>
            <button
              type="button"
              onClick={() => applyFormat("bold")}
              className="px-2.5 py-1 rounded-lg text-xs font-bold hover:bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
            >
              B
            </button>
            <button
              type="button"
              onClick={() => applyFormat("italic")}
              className="px-2.5 py-1 rounded-lg text-xs italic font-serif hover:bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
            >
              I
            </button>
            <button
              type="button"
              onClick={() => applyFormat("underline")}
              className="px-2.5 py-1 rounded-lg text-xs underline hover:bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
            >
              U
            </button>
            <button
              type="button"
              onClick={() => applyFormat("insertUnorderedList")}
              className="px-2.5 py-1 rounded-lg text-xs hover:bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
            >
              &bull; List
            </button>
            <button
              type="button"
              onClick={() => applyFormat("formatBlock", "BLOCKQUOTE")}
              className="px-2.5 py-1 rounded-lg text-xs hover:bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
            >
              &ldquo; Quote
            </button>
            <button
              type="button"
              onClick={() => applyFormat("formatBlock", "PRE")}
              className="px-2.5 py-1 rounded-lg font-mono-code text-xs hover:bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
            >
              &lt;/&gt;
            </button>
            <button
              type="button"
              onClick={handleInsertLink}
              className="px-2.5 py-1 rounded-lg text-xs hover:bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
            >
              Link
            </button>
          </div>

          <div>
            <label htmlFor="note-content-editor" className="sr-only">
              Note Content
            </label>
            <div
              id="note-content-editor"
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              role="textbox"
              aria-multiline="true"
              aria-label="Note Content"
              onInput={syncEditorContent}
              className="min-h-[220px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] p-4 text-sm leading-relaxed text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-amber)] focus:ring-2 focus:ring-[var(--accent-amber)]/20 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--accent-amber)] [&_blockquote]:pl-3 [&_blockquote]:italic [&_pre]:font-mono-code [&_pre]:bg-[var(--bg-elevated)] [&_pre]:p-2.5 [&_pre]:rounded-lg [&_a]:text-[var(--accent-amber)] [&_a]:underline"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="note-tag-input"
              className="block font-mono-code text-[11px] uppercase tracking-wider text-[var(--text-muted)]"
            >
              Tags ({tags.length}/{MAX_TAGS})
            </label>

            <div className="flex gap-2">
              <input
                id="note-tag-input"
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleTagKeyDown}
                placeholder="Add a tag and press Enter..."
                className="flex-1 rounded-lg px-3 py-1.5 text-xs bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent-amber)]"
              />
              <button
                type="button"
                onClick={addTag}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:border-[var(--accent-amber)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] font-mono-code text-xs text-[var(--text-primary)]"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      aria-label={`Remove tag ${tag}`}
                      className="text-[var(--text-muted)] hover:text-[var(--text-danger)] cursor-pointer"
                    >
                      <CloseIcon className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--bg-input)]/50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2 rounded-lg bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-[var(--accent-fg)] text-xs font-semibold transition cursor-pointer"
          >
            {isSaving
              ? "Saving..."
              : isEditing
                ? "Save Changes"
                : "Create Note"}
          </button>
        </div>
      </form>
    </section>
  );
}