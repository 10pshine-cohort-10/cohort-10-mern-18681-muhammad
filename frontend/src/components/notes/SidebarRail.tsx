import { useEffect, useState } from "react";
import {
  ArchiveBoxIcon,
  BrandNibIcon,
  CloseIcon,
  NotesDocIcon,
  PlusIcon,
} from "../ui/Icons";
import { ThemeToggle } from "../ui/ThemeToggle";

interface SidebarRailProps {
  userName: string;
  userEmail: string;
  isArchived: boolean;
  selectedTag: string;
  availableTags: string[];
  onCreateNew: () => void;
  onSelectArchived: (archived: boolean) => void;
  onSelectTag: (tag: string) => void;
  onOpenProfile: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function SidebarRail({
  userName,
  userEmail,
  isArchived,
  selectedTag,
  availableTags,
  onCreateNew,
  onSelectArchived,
  onSelectTag,
  onOpenProfile,
  mobileOpen,
  onCloseMobile,
}: SidebarRailProps) {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return true;
    }
    return window.matchMedia("(min-width: 1024px)").matches;
  });

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches);
    };
    mediaQuery.addEventListener("change", handleChange);
    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, []);

  const initials = userName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const handleViewSwitch = (archived: boolean) => {
    onSelectArchived(archived);
    onCloseMobile();
  };

  const handleTagClick = (tag: string) => {
    onSelectTag(selectedTag === tag ? "" : tag);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        aria-label="Workspace navigation"
        inert={!isDesktop && !mobileOpen}
        aria-hidden={!isDesktop && !mobileOpen}
        className={`fixed inset-y-0 left-0 z-40 w-64 shrink-0 flex flex-col justify-between border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="space-y-6 overflow-y-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BrandNibIcon />
              <span className="text-base font-semibold tracking-tight">
                FlowNote
              </span>
            </div>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] lg:hidden cursor-pointer"
            >
              <CloseIcon />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onCreateNew();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-[var(--accent-fg)] text-sm font-semibold shadow-sm transition cursor-pointer"
          >
            <PlusIcon />
            <span>New Note</span>
          </button>

          <nav className="space-y-1">
            <p className="px-2.5 pb-1 font-mono-code text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Library
            </p>
            <button
              type="button"
              onClick={() => handleViewSwitch(false)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                !isArchived
                  ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-hairline)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]"
              }`}
            >
              <NotesDocIcon />
              <span>Active Notes</span>
            </button>

            <button
              type="button"
              onClick={() => handleViewSwitch(true)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                isArchived
                  ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-hairline)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]"
              }`}
            >
              <ArchiveBoxIcon />
              <span>Archived</span>
            </button>
          </nav>

          {availableTags.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-2.5">
                <p className="font-mono-code text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Tags
                </p>
                {selectedTag && (
                  <button
                    type="button"
                    onClick={() => onSelectTag("")}
                    className="text-[11px] text-[var(--accent-amber)] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 px-1">
                {availableTags.map((tag) => {
                  const isActive = selectedTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleTagClick(tag)}
                      className={`px-2.5 py-1 rounded-full border text-xs transition cursor-pointer ${
                        isActive
                          ? "border-[var(--accent-amber)] bg-[var(--accent-amber)]/15 text-[var(--accent-amber)] font-medium"
                          : "border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-[var(--border-hairline)] space-y-2.5">
          <ThemeToggle className="w-full" />

          <button
            type="button"
            onClick={() => {
              onOpenProfile();
              onCloseMobile();
            }}
            className="w-full flex items-center gap-2.5 p-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] hover:bg-[var(--bg-elevated)] text-left transition cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-[var(--accent-amber)] text-[var(--accent-fg)] flex items-center justify-center text-xs font-bold shrink-0">
              {initials || "U"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold truncate text-[var(--text-primary)]">
                {userName}
              </p>
              <p className="text-[11px] truncate text-[var(--text-muted)]">
                {userEmail}
              </p>
            </div>
          </button>
        </div>
      </aside>
    </>
  );
}