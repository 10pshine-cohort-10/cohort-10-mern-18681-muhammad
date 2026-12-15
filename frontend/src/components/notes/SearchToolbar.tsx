import { useEffect, useRef } from "react";
import type { NoteSortField, NoteSortOrder } from "../../types/note.types";
import { CloseIcon, MenuIcon, SearchIcon } from "../ui/Icons";

interface SearchToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  sortBy: NoteSortField;
  orderBy: NoteSortOrder;
  onSortByChange: (field: NoteSortField) => void;
  onToggleOrder: () => void;
  selectedTag: string;
  onClearTag: () => void;
  totalCount: number;
  isArchived: boolean;
  onOpenMobileMenu: () => void;
  isModalOpen?: boolean;
}

export function SearchToolbar({
  search,
  onSearchChange,
  sortBy,
  orderBy,
  onSortByChange,
  onToggleOrder,
  selectedTag,
  onClearTag,
  totalCount,
  isArchived,
  onOpenMobileMenu,
  isModalOpen = false,
}: SearchToolbarProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        isModalOpen ||
        document.querySelector('[role="dialog"][aria-modal="true"]')
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isModalOpen]);

  return (
    <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/80 backdrop-blur-md px-4 py-3 sm:px-6 space-y-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="p-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-primary)] lg:hidden cursor-pointer"
        >
          <MenuIcon />
        </button>

        <div className="relative flex-1 min-w-[200px]">
          <SearchIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            ref={searchInputRef}
            type="text"
            role="searchbox"
            aria-label="Search notes"
            maxLength={100}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search notes by title or content..."
            className="w-full rounded-xl pl-9 pr-16 py-2 text-sm bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent-amber)] focus:ring-2 focus:ring-[var(--accent-amber)]/20 transition"
          />
          {search ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] font-mono-code text-[10px] text-[var(--text-muted)]">
              Ctrl K
            </kbd>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Sort notes by"
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value as NoteSortField)}
            className="rounded-lg px-2.5 py-2 text-xs font-medium bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-amber)] cursor-pointer"
          >
            <option value="updatedAt">Last Updated</option>
            <option value="createdAt">Date Created</option>
            <option value="title">Title</option>
          </select>

          <button
            type="button"
            onClick={onToggleOrder}
            aria-label={`Sort direction: ${orderBy === "desc" ? "descending" : "ascending"}`}
            className="px-2.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] hover:bg-[var(--bg-elevated)] font-mono-code text-xs text-[var(--text-primary)] transition cursor-pointer"
          >
            {orderBy === "desc" ? "↓ Desc" : "↑ Asc"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <div className="flex items-center gap-2">
          <span className="font-medium text-[var(--text-primary)]">
            {isArchived ? "Archived Notes" : "Active Notes"}
          </span>
          <span>&middot;</span>
          <span className="font-mono-code">
            {totalCount} {totalCount === 1 ? "note" : "notes"}
          </span>
        </div>

        {selectedTag && (
          <button
            type="button"
            onClick={onClearTag}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--accent-amber)] text-[var(--accent-amber)] text-[11px] font-medium cursor-pointer"
          >
            <span>#{selectedTag}</span>
            <CloseIcon className="w-3 h-3" />
          </button>
        )}
      </div>
    </header>
  );
}