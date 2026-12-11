import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { NoteCard } from "../components/notes/NoteCard";
import { NoteEditor } from "../components/notes/NoteEditor";
import { SearchToolbar } from "../components/notes/SearchToolbar";
import { SidebarRail } from "../components/notes/SidebarRail";
import { ProfileModal } from "../components/profile/ProfileModal";
import { PinIcon, PlusIcon } from "../components/ui/Icons";
import { useAuth } from "../context/auth";
import { noteService } from "../services/note.service";
import type { ApiErrorPayload } from "../types/auth.types";
import type {
  CreateNotePayload,
  NoteItem,
  NotesQueryParams,
  NoteSortField,
  NoteSortOrder,
  PaginationMeta,
  UpdateNotePayload,
} from "../types/note.types";

const DEFAULT_PAGINATION: PaginationMeta = {
  totalCount: 0,
  totalPages: 1,
  currentPage: 1,
  limit: 12,
  hasNextPage: false,
  hasPrevPage: false,
};

const FOCUSABLE_SELECTOR =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

const extractApiError = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const payload = error.response?.data;
    if (payload?.errors && payload.errors.length > 0) {
      return payload.errors[0];
    }
    if (payload?.message) {
      return payload.message;
    }
  }
  return fallback;
};

type FetchNotesOutcome =
  | { status: "aborted" }
  | {
      status: "success";
      notes: NoteItem[];
      pagination: PaginationMeta;
    }
  | { status: "error"; message: string };

const loadNotesPage = async (
  query: NotesQueryParams,
  signal: AbortSignal,
): Promise<FetchNotesOutcome> => {
  try {
    const data = await noteService.getNotes(query, signal);
    return {
      status: "success",
      notes: data.notes,
      pagination: data.pagination,
    };
  } catch (error) {
    if (axios.isCancel(error)) {
      return { status: "aborted" };
    }
    return {
      status: "error",
      message: extractApiError(error, "Unable to load notes right now."),
    };
  }
};

export function DashboardPage() {
  const { user } = useAuth();

  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [pagination, setPagination] =
    useState<PaginationMeta>(DEFAULT_PAGINATION);
  const [knownTags, setKnownTags] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState("");
  const [isArchived, setIsArchived] = useState(false);
  const [sortBy, setSortBy] = useState<NoteSortField>("updatedAt");
  const [orderBy, setOrderBy] = useState<NoteSortOrder>("desc");
  const [reloadTick, setReloadTick] = useState(0);

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [selectedNote, setSelectedNote] = useState<NoteItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingNoteIds, setPendingNoteIds] = useState<Set<string>>(
    () => new Set(),
  );

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [pendingDeleteNote, setPendingDeleteNote] = useState<NoteItem | null>(
    null,
  );

  const editorSessionTokenRef = useRef(0);
  const selectedNoteRef = useRef<NoteItem | null>(null);
  const deleteDialogRef = useRef<HTMLDivElement>(null);
  const cancelDeleteButtonRef = useRef<HTMLButtonElement>(null);

  const updateSelectedNote = (next: NoteItem | null) => {
    selectedNoteRef.current = next;
    setSelectedNote(next);
  };

  const markNotePending = (noteId: string, pending: boolean) => {
    setPendingNoteIds((prev) => {
      const next = new Set(prev);
      if (pending) {
        next.add(noteId);
      } else {
        next.delete(noteId);
      }
      return next;
    });
  };

  useEffect(() => {
    if (search === debouncedSearch) {
      return;
    }
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setDebouncedSearch(search);
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [search, debouncedSearch]);

  useEffect(() => {
    const controller = new AbortController();

    void loadNotesPage(
      {
        page,
        limit: 12,
        search: debouncedSearch,
        tag: selectedTag,
        isArchived,
        sortBy,
        orderBy,
      },
      controller.signal,
    ).then((outcome) => {
      if (outcome.status === "aborted") {
        return;
      }
      if (outcome.status === "error") {
        setFetchError(outcome.message);
        setIsLoading(false);
        return;
      }

      const maxPage = Math.max(1, outcome.pagination.totalPages);
      if (page > maxPage) {
        setPagination(outcome.pagination);
        setPage(maxPage);
        return;
      }

      setFetchError(null);
      setNotes(outcome.notes);
      setPagination(outcome.pagination);
      setKnownTags((prev) => {
        const merged = new Set(prev);
        for (const item of outcome.notes) {
          for (const tag of item.tags) {
            merged.add(tag);
          }
        }
        return Array.from(merged).sort();
      });
      setIsLoading(false);
    });

    return () => {
      controller.abort();
    };
  }, [
    page,
    debouncedSearch,
    selectedTag,
    isArchived,
    sortBy,
    orderBy,
    reloadTick,
  ]);

  const isDeleteModalOpen = Boolean(pendingDeleteNote);
  const pendingDeleteId = pendingDeleteNote?._id ?? null;
  const isDeleteBusy = pendingDeleteId
    ? pendingNoteIds.has(pendingDeleteId)
    : false;

  useEffect(() => {
    if (!isDeleteModalOpen) {
      return;
    }
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    cancelDeleteButtonRef.current?.focus();

    return () => {
      previouslyFocused?.focus();
    };
  }, [isDeleteModalOpen]);

  useEffect(() => {
    if (!isDeleteModalOpen) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!isDeleteBusy) {
          setPendingDeleteNote(null);
        }
        return;
      }

      if (e.key === "Tab" && deleteDialogRef.current) {
        const focusables = Array.from(
          deleteDialogRef.current.querySelectorAll<HTMLElement>(
            FOCUSABLE_SELECTOR,
          ),
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !deleteDialogRef.current.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !deleteDialogRef.current.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDeleteModalOpen, isDeleteBusy]);

  const refreshNotesList = () => {
    setIsLoading(true);
    setReloadTick((prev) => prev + 1);
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (page !== 1) {
      setIsLoading(true);
      setPage(1);
    }
  };

  const handleSelectArchived = (archived: boolean) => {
    if (archived === isArchived) {
      return;
    }
    setIsLoading(true);
    setIsArchived(archived);
    setPage(1);
    editorSessionTokenRef.current += 1;
    updateSelectedNote(null);
    setIsEditorOpen(false);
  };

  const handleSelectTag = (tag: string) => {
    if (tag === selectedTag) {
      return;
    }
    setIsLoading(true);
    setSelectedTag(tag);
    setPage(1);
  };

  const handleSortByChange = (field: NoteSortField) => {
    if (field === sortBy) {
      return;
    }
    setIsLoading(true);
    setSortBy(field);
    setPage(1);
  };

  const handleToggleOrder = () => {
    setIsLoading(true);
    setOrderBy((prev) => (prev === "desc" ? "asc" : "desc"));
    setPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage === page) {
      return;
    }
    setIsLoading(true);
    setPage(nextPage);
  };

  const handleCreateNew = () => {
    setActionError(null);
    editorSessionTokenRef.current += 1;
    updateSelectedNote(null);
    setIsEditorOpen(true);
  };

  const handleSelectNote = (note: NoteItem) => {
    setActionError(null);
    editorSessionTokenRef.current += 1;
    updateSelectedNote(note);
    setIsEditorOpen(true);
  };

  const handleCloseEditor = () => {
    editorSessionTokenRef.current += 1;
    setIsEditorOpen(false);
    updateSelectedNote(null);
  };

  const handleSaveNote = async (
    payload: CreateNotePayload | UpdateNotePayload,
    noteId?: string,
  ): Promise<void> => {
    const sessionToken = editorSessionTokenRef.current;
    setIsSaving(true);
    setActionError(null);
    try {
      if (noteId) {
        const { note } = await noteService.updateNote(noteId, payload);
        if (sessionToken === editorSessionTokenRef.current) {
          updateSelectedNote(note);
        }
      } else {
        const { note } = await noteService.createNote(
          payload as CreateNotePayload,
        );
        if (sessionToken === editorSessionTokenRef.current) {
          updateSelectedNote(note);
        }
        if (isArchived) {
          setIsArchived(false);
        }
        setPage(1);
      }
      refreshNotesList();
    } catch (error) {
      throw new Error(extractApiError(error, "Unable to save note."), {
        cause: error,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePin = async (note: NoteItem): Promise<void> => {
    const targetId = note._id;
    const sessionToken = editorSessionTokenRef.current;
    markNotePending(targetId, true);
    setActionError(null);
    try {
      const { note: updated } = await noteService.updateNote(targetId, {
        isPinned: !note.isPinned,
      });
      if (
        sessionToken === editorSessionTokenRef.current &&
        selectedNoteRef.current?._id === targetId
      ) {
        updateSelectedNote(updated);
      }
      refreshNotesList();
    } catch (error) {
      setActionError(extractApiError(error, "Unable to update pin status."));
    } finally {
      markNotePending(targetId, false);
    }
  };

  const handleToggleArchive = async (note: NoteItem): Promise<void> => {
    const targetId = note._id;
    const sessionToken = editorSessionTokenRef.current;
    markNotePending(targetId, true);
    setActionError(null);
    try {
      await noteService.updateNote(targetId, {
        isArchived: !note.isArchived,
      });
      if (
        sessionToken === editorSessionTokenRef.current &&
        selectedNoteRef.current?._id === targetId
      ) {
        editorSessionTokenRef.current += 1;
        updateSelectedNote(null);
        setIsEditorOpen(false);
      }
      refreshNotesList();
    } catch (error) {
      setActionError(extractApiError(error, "Unable to update archive status."));
    } finally {
      markNotePending(targetId, false);
    }
  };

  const confirmDeleteNote = async (): Promise<void> => {
    if (!pendingDeleteNote) {
      return;
    }

    const noteToDelete = pendingDeleteNote;
    const sessionToken = editorSessionTokenRef.current;
    markNotePending(noteToDelete._id, true);
    setActionError(null);
    try {
      await noteService.deleteNote(noteToDelete._id);
      if (
        sessionToken === editorSessionTokenRef.current &&
        selectedNoteRef.current?._id === noteToDelete._id
      ) {
        editorSessionTokenRef.current += 1;
        updateSelectedNote(null);
        setIsEditorOpen(false);
      }
      setPendingDeleteNote(null);
      refreshNotesList();
    } catch (error) {
      setActionError(extractApiError(error, "Unable to delete note."));
      setPendingDeleteNote(null);
    } finally {
      markNotePending(noteToDelete._id, false);
    }
  };

  const pinnedNotes = notes.filter((n) => n.isPinned);
  const regularNotes = notes.filter((n) => !n.isPinned);
  const anyModalOpen = profileOpen || isDeleteModalOpen;

  return (
    <div className="h-screen overflow-hidden flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div
        inert={anyModalOpen}
        className="flex flex-1 min-w-0 h-full overflow-hidden"
      >
        <SidebarRail
          userName={user?.name ?? "Writer"}
          userEmail={user?.email ?? ""}
          isArchived={isArchived}
          selectedTag={selectedTag}
          availableTags={knownTags}
          onCreateNew={handleCreateNew}
          onSelectArchived={handleSelectArchived}
          onSelectTag={handleSelectTag}
          onOpenProfile={() => setProfileOpen(true)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <SearchToolbar
            search={search}
            onSearchChange={handleSearchChange}
            sortBy={sortBy}
            orderBy={orderBy}
            onSortByChange={handleSortByChange}
            onToggleOrder={handleToggleOrder}
            selectedTag={selectedTag}
            onClearTag={() => handleSelectTag("")}
            totalCount={pagination.totalCount}
            isArchived={isArchived}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            isModalOpen={anyModalOpen}
          />

          <div className="flex-1 min-h-0 flex overflow-hidden">
            <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {(fetchError || actionError) && (
                <div
                  role="alert"
                  className="rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: "var(--bg-danger)",
                    borderColor: "var(--border-danger)",
                    color: "var(--text-danger)",
                  }}
                >
                  <span>{actionError ?? fetchError}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      refreshNotesList();
                    }}
                    className="underline font-semibold shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {isLoading && notes.length === 0 ? (
                <div
                  role="status"
                  className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
                >
                  {[1, 2, 3, 4, 5, 6].map((slot) => (
                    <div
                      key={slot}
                      className="h-44 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] animate-pulse"
                    />
                  ))}
                </div>
              ) : notes.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center space-y-3 max-w-md mx-auto mt-10">
                  <h2 className="text-base font-semibold">
                    {debouncedSearch || selectedTag
                      ? "No matching notes found"
                      : isArchived
                        ? "No archived notes yet"
                        : "Your workspace is clear"}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {debouncedSearch || selectedTag
                      ? "Try adjusting your search keywords or clearing active filters."
                      : isArchived
                        ? "Notes you archive from your library will appear safely here."
                        : "Capture your first idea, checklist, or technical snippet."}
                  </p>
                  {!isArchived && !debouncedSearch && !selectedTag && (
                    <button
                      type="button"
                      onClick={handleCreateNew}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-[var(--accent-fg)] text-xs font-semibold transition cursor-pointer"
                    >
                      <PlusIcon className="w-3.5 h-3.5" />
                      <span>Create Your First Note</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  {pinnedNotes.length > 0 && (
                    <section aria-label="Pinned notes" className="space-y-3">
                      <div className="flex items-center gap-1.5 font-mono-code text-[11px] uppercase tracking-wider text-[var(--accent-amber)]">
                        <PinIcon filled className="w-3.5 h-3.5" />
                        <span>Pinned ({pinnedNotes.length})</span>
                      </div>

                      <div
                        className={`grid gap-4 sm:grid-cols-2 ${
                          isEditorOpen ? "xl:grid-cols-2" : "xl:grid-cols-3"
                        }`}
                      >
                        {pinnedNotes.map((note) => (
                          <NoteCard
                            key={note._id}
                            note={note}
                            isSelected={
                              isEditorOpen && selectedNote?._id === note._id
                            }
                            isBusy={pendingNoteIds.has(note._id)}
                            onSelect={handleSelectNote}
                            onTogglePin={(item) => void handleTogglePin(item)}
                            onToggleArchive={(item) =>
                              void handleToggleArchive(item)
                            }
                            onDelete={(item) => setPendingDeleteNote(item)}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {regularNotes.length > 0 && (
                    <section aria-label="All notes" className="space-y-3">
                      {pinnedNotes.length > 0 && (
                        <p className="font-mono-code text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                          All Notes ({regularNotes.length})
                        </p>
                      )}

                      <div
                        className={`grid gap-4 sm:grid-cols-2 ${
                          isEditorOpen ? "xl:grid-cols-2" : "xl:grid-cols-3"
                        }`}
                      >
                        {regularNotes.map((note) => (
                          <NoteCard
                            key={note._id}
                            note={note}
                            isSelected={
                              isEditorOpen && selectedNote?._id === note._id
                            }
                            isBusy={pendingNoteIds.has(note._id)}
                            onSelect={handleSelectNote}
                            onTogglePin={(item) => void handleTogglePin(item)}
                            onToggleArchive={(item) =>
                              void handleToggleArchive(item)
                            }
                            onDelete={(item) => setPendingDeleteNote(item)}
                          />
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}

              {pagination.totalPages > 1 && (
                <nav
                  aria-label="Pagination"
                  className="pt-2 flex items-center justify-center gap-3"
                >
                  <button
                    type="button"
                    disabled={!pagination.hasPrevPage || isLoading}
                    onClick={() => handlePageChange(pagination.currentPage - 1)}
                    className="px-3.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-medium cursor-pointer"
                  >
                    Previous
                  </button>
                  <span className="font-mono-code text-xs text-[var(--text-muted)]">
                    Page {pagination.currentPage} of {pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={!pagination.hasNextPage || isLoading}
                    onClick={() => handlePageChange(pagination.currentPage + 1)}
                    className="px-3.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-medium cursor-pointer"
                  >
                    Next
                  </button>
                </nav>
              )}
            </main>

            {isEditorOpen && (
              <div className="fixed inset-0 z-40 lg:static lg:inset-auto lg:w-[430px] xl:w-[490px] shrink-0">
                <NoteEditor
                  key={selectedNote?._id ?? "new"}
                  note={selectedNote}
                  isSaving={isSaving}
                  onSave={handleSaveNote}
                  onClose={handleCloseEditor}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {profileOpen && <ProfileModal onClose={() => setProfileOpen(false)} />}

      {pendingDeleteNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div
            ref={deleteDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-note-dialog-title"
            className="w-full max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] p-6 space-y-4"
          >
            <div className="space-y-1.5">
              <h2
                id="delete-note-dialog-title"
                className="text-base font-semibold text-[var(--text-primary)]"
              >
                Delete Note
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Are you sure you want to permanently delete &ldquo;
                <span className="font-medium text-[var(--text-primary)]">
                  {pendingDeleteNote.title}
                </span>
                &rdquo;? This action cannot be undone.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                ref={cancelDeleteButtonRef}
                type="button"
                disabled={isDeleteBusy}
                onClick={() => setPendingDeleteNote(null)}
                className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] bg-transparent hover:bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] transition cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleteBusy}
                onClick={() => void confirmDeleteNote()}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium shadow-xs transition cursor-pointer disabled:opacity-60"
              >
                {isDeleteBusy ? "Deleting..." : "Delete Note"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
