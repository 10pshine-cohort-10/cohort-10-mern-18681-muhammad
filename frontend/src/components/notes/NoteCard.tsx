import DOMPurify from "dompurify";
import type { NoteItem } from "../../types/note.types";
import { ArchiveBoxIcon, PinIcon, TrashIcon } from "../ui/Icons";

interface NoteCardProps {
  note: NoteItem;
  isSelected: boolean;
  isBusy: boolean;
  onSelect: (note: NoteItem) => void;
  onTogglePin: (note: NoteItem) => void;
  onToggleArchive: (note: NoteItem) => void;
  onDelete: (note: NoteItem) => void;
}

const getPlainTextPreview = (html: string): string => {
  const clean = DOMPurify.sanitize(html, { ALLOWED_TAGS: [] });
  return clean.replace(/\s+/g, " ").trim();
};

const formatRelativeDate = (isoDate: string): string => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
};

export function NoteCard({
  note,
  isSelected,
  isBusy,
  onSelect,
  onTogglePin,
  onToggleArchive,
  onDelete,
}: NoteCardProps) {
  const preview = getPlainTextPreview(note.content);
  const dateLabel = formatRelativeDate(note.updatedAt);

  return (
    <article
      className={`group rounded-2xl border bg-[var(--bg-surface)] shadow-[var(--shadow-card)] transition flex flex-col justify-between overflow-hidden ${
        note.isPinned
          ? "border-[var(--border-hairline)] border-t-2 border-t-[var(--accent-amber)]"
          : "border-[var(--border-hairline)]"
      } ${
        isSelected
          ? "ring-2 ring-[var(--accent-amber)]/60 border-[var(--accent-amber)]"
          : "hover:border-[var(--accent-amber)]/50"
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(note)}
        className="p-4 text-left space-y-2.5 flex-1 cursor-pointer focus:outline-none"
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] line-clamp-1">
            {note.title}
          </h3>
          {note.isPinned && (
            <span
              title="Pinned note"
              className="text-[var(--accent-amber)] shrink-0 mt-0.5"
            >
              <PinIcon filled className="w-3.5 h-3.5" />
            </span>
          )}
        </div>

        <p className="text-xs leading-relaxed text-[var(--text-muted)] line-clamp-3 min-h-[3.25rem]">
          {preview || "Empty note"}
        </p>

        {note.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {note.tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] font-mono-code text-[10px] text-[var(--text-muted)]"
              >
                #{tag}
              </span>
            ))}
            {note.tags.length > 4 && (
              <span className="text-[10px] text-[var(--text-muted)] px-1">
                +{note.tags.length - 4}
              </span>
            )}
          </div>
        )}
      </button>

      <div className="px-4 py-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-input)]/60 flex items-center justify-between gap-2">
        <span className="font-mono-code text-[11px] text-[var(--text-muted)]">
          {dateLabel}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(note);
            }}
            title={note.isPinned ? "Unpin note" : "Pin note"}
            aria-label={note.isPinned ? "Unpin note" : "Pin note"}
            className={`p-1.5 rounded-lg transition cursor-pointer disabled:opacity-50 ${
              note.isPinned
                ? "text-[var(--accent-amber)] bg-[var(--accent-amber)]/10"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            }`}
          >
            <PinIcon filled={note.isPinned} className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={(e) => {
              e.stopPropagation();
              onToggleArchive(note);
            }}
            title={note.isArchived ? "Restore from archive" : "Archive note"}
            aria-label={
              note.isArchived ? "Restore from archive" : "Archive note"
            }
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition cursor-pointer disabled:opacity-50"
          >
            <ArchiveBoxIcon className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(note);
            }}
            title="Delete note"
            aria-label="Delete note"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-red-500/10 hover:text-[var(--text-danger)] transition cursor-pointer disabled:opacity-50"
          >
            <TrashIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}