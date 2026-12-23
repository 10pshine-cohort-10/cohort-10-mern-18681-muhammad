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

interface ActiveFormats {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  unorderedList: boolean;
  orderedList: boolean;
  blockTag: "H2" | "BLOCKQUOTE" | "PRE" | "P";
}

const DEFAULT_ACTIVE_FORMATS: ActiveFormats = {
  bold: false,
  italic: false,
  underline: false,
  unorderedList: false,
  orderedList: false,
  blockTag: "P",
};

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

const BLOCK_TAG_SET = new Set([
  "P",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "BLOCKQUOTE",
  "PRE",
  "UL",
  "OL",
  "DIV",
]);

const normalizeEditorBlocks = (editorEl: HTMLDivElement): void => {
  const rawChildren = Array.from(editorEl.childNodes);
  let inlineBuffer: ChildNode[] = [];

  const flushInlineBuffer = (beforeNode: ChildNode | null) => {
    if (inlineBuffer.length === 0) {
      return;
    }
    const hasMeaningfulContent = inlineBuffer.some(
      (n) =>
        n.nodeType !== Node.TEXT_NODE || (n.textContent ?? "").length > 0,
    );
    if (hasMeaningfulContent) {
      const p = document.createElement("p");
      for (const item of inlineBuffer) {
        p.appendChild(item);
      }
      if (beforeNode) {
        beforeNode.before(p);
      } else {
        editorEl.append(p);
      }
    }
    inlineBuffer = [];
  };

  for (const child of rawChildren) {
    if (
      child instanceof HTMLElement &&
      BLOCK_TAG_SET.has(child.tagName.toUpperCase())
    ) {
      flushInlineBuffer(child);
      const upper = child.tagName.toUpperCase();
      if (
        (upper === "P" || upper === "H2" || upper === "DIV") &&
        child.firstElementChild &&
        ["UL", "OL", "P", "H2", "BLOCKQUOTE", "PRE"].includes(
          child.firstElementChild.tagName.toUpperCase(),
        )
      ) {
        const innerNodes = Array.from(child.childNodes);
        const fragment = document.createDocumentFragment();
        for (const node of innerNodes) {
          fragment.appendChild(node);
        }
        child.replaceWith(fragment);
      }
    } else {
      inlineBuffer.push(child);
    }
  }
  flushInlineBuffer(null);
};

const getEditableBlockUnits = (editorEl: HTMLDivElement): HTMLElement[] => {
  const units: HTMLElement[] = [];
  for (const child of Array.from(editorEl.children)) {
    if (!(child instanceof HTMLElement)) {
      continue;
    }
    const tag = child.tagName.toUpperCase();
    if (tag === "UL" || tag === "OL") {
      for (const li of Array.from(child.children)) {
        if (li instanceof HTMLElement && li.tagName.toUpperCase() === "LI") {
          units.push(li);
        }
      }
    } else {
      units.push(child);
    }
  }
  return units;
};

const findEditableUnit = (
  editorEl: HTMLDivElement,
  node: Node | null,
): HTMLElement | null => {
  let current: Node | null = node;
  let fallbackDirectChild: HTMLElement | null = null;
  let topLevelListItem: HTMLElement | null = null;

  while (current && current !== editorEl) {
    if (current instanceof HTMLElement) {
      const parent = current.parentNode;
      if (parent === editorEl) {
        fallbackDirectChild = current;
      } else if (
        current.tagName.toUpperCase() === "LI" &&
        parent instanceof HTMLElement &&
        (parent.tagName.toUpperCase() === "UL" ||
          parent.tagName.toUpperCase() === "OL") &&
        parent.parentNode === editorEl
      ) {
        topLevelListItem = current;
      }
    }
    current = current.parentNode;
  }

  return topLevelListItem ?? fallbackDirectChild;
};

interface SelectionBoundaryMarkers {
  startContainer: Node;
  endContainer: Node;
}

const getSaveButtonLabel = (isSaving: boolean, isEditing: boolean): string => {
  if (isSaving) {
    return "Saving...";
  }
  return isEditing ? "Save Changes" : "Create Note";
};

const execEditorCommand = (command: string, value?: string): void => {
  if (typeof document.execCommand === "function") {
    document.execCommand(command, false, value);
  }
};

const queryCommandSafe = (command: string): boolean => {
  if (typeof document.queryCommandState !== "function") {
    return false;
  }
  try {
    return document.queryCommandState(command);
  } catch {
    return false;
  }
};

const detectSelectionBlockTag = (
  editorEl: HTMLDivElement,
  selection: Selection | null,
): ActiveFormats["blockTag"] => {
  if (!selection || selection.rangeCount === 0) {
    return "P";
  }
  let current: Node | null = selection.anchorNode;
  while (current && current !== editorEl) {
    if (current instanceof HTMLElement) {
      const tag = current.tagName.toUpperCase();
      if (tag === "H2" || tag === "BLOCKQUOTE" || tag === "PRE") {
        return tag;
      }
    }
    current = current.parentNode;
  }
  return "P";
};

const createConvertedElement = (
  source: HTMLElement,
  nextTagName: string,
  markers: SelectionBoundaryMarkers,
): HTMLElement => {
  const replacement = document.createElement(nextTagName);
  replacement.append(...Array.from(source.childNodes));
  if (!replacement.hasChildNodes()) {
    replacement.innerHTML = "<br>";
  }
  if (markers.startContainer === source) {
    markers.startContainer = replacement;
  }
  if (markers.endContainer === source) {
    markers.endContainer = replacement;
  }
  return replacement;
};

const convertBlockUnit = (
  unit: HTMLElement,
  nextTagName: string,
  markers: SelectionBoundaryMarkers,
): void => {
  if (unit.tagName.toLowerCase() === nextTagName) {
    return;
  }
  const replacement = createConvertedElement(unit, nextTagName, markers);
  unit.replaceWith(replacement);
};

const detachNestedLists = (item: HTMLElement): HTMLElement[] => {
  const nestedLists = Array.from(item.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement &&
      (child.tagName.toUpperCase() === "UL" ||
        child.tagName.toUpperCase() === "OL"),
  );
  for (const nested of nestedLists) {
    item.removeChild(nested);
  }
  return nestedLists;
};

const appendUntouchedListItem = (
  fragment: DocumentFragment,
  untouchedBucket: HTMLElement | null,
  listTag: string,
  item: HTMLElement,
): HTMLElement => {
  const bucket = untouchedBucket ?? document.createElement(listTag);
  if (!untouchedBucket) {
    fragment.appendChild(bucket);
  }
  bucket.appendChild(item);
  return bucket;
};

const splitListByTouchedSet = (
  listEl: HTMLElement,
  touchedSet: Set<HTMLElement>,
  nextTagName: string,
  markers: SelectionBoundaryMarkers,
): void => {
  const listTag = listEl.tagName.toLowerCase();
  const fragment = document.createDocumentFragment();
  let untouchedListBucket: HTMLElement | null = null;

  for (const item of Array.from(listEl.children)) {
    if (!(item instanceof HTMLElement)) {
      continue;
    }
    if (!touchedSet.has(item)) {
      untouchedListBucket = appendUntouchedListItem(
        fragment,
        untouchedListBucket,
        listTag,
        item,
      );
      continue;
    }

    untouchedListBucket = null;
    const nestedLists = detachNestedLists(item);
    const replacement = createConvertedElement(item, nextTagName, markers);
    fragment.append(replacement, ...nestedLists);
  }

  listEl.replaceWith(fragment);
};

const captureEditorRange = (
  editorEl: HTMLDivElement,
  selection: Selection | null,
): Range | null => {
  if (
    selection &&
    selection.rangeCount > 0 &&
    editorEl.contains(selection.anchorNode)
  ) {
    return selection.getRangeAt(0).cloneRange();
  }
  return null;
};

const focusEditorPreservingSelection = (
  editorEl: HTMLDivElement,
  ensureRoot: () => void,
): Selection | null => {
  const selection = window.getSelection();
  const capturedRange = captureEditorRange(editorEl, selection);
  if (document.activeElement !== editorEl) {
    editorEl.focus();
  }
  ensureRoot();
  if (capturedRange && selection) {
    selection.removeAllRanges();
    selection.addRange(capturedRange);
  }
  return selection;
};

const applyToggleBlockUnits = (
  editorEl: HTMLDivElement,
  selection: Selection,
  targetTag: "H2" | "BLOCKQUOTE" | "PRE",
): void => {
  const activeRange = selection.getRangeAt(0);
  const savedStartOffset = activeRange.startOffset;
  const savedEndOffset = activeRange.endOffset;
  const markers: SelectionBoundaryMarkers = {
    startContainer: activeRange.startContainer,
    endContainer: activeRange.endContainer,
  };

  const allUnits = getEditableBlockUnits(editorEl);
  const startUnit =
    findEditableUnit(editorEl, markers.startContainer) ?? allUnits[0] ?? null;
  const endUnit =
    findEditableUnit(editorEl, markers.endContainer) ?? startUnit;

  if (!startUnit || !endUnit) {
    return;
  }

  const startIdx = allUnits.indexOf(startUnit);
  const endIdx = allUnits.indexOf(endUnit);
  const low = Math.min(startIdx, endIdx);
  const high = Math.max(startIdx, endIdx);
  const touchedUnits = allUnits.slice(low, high + 1);
  const touchedSet = new Set(touchedUnits);

  const allAlreadyTarget = touchedUnits.every(
    (unit) => unit.tagName.toUpperCase() === targetTag,
  );
  const nextTagName = allAlreadyTarget ? "p" : targetTag.toLowerCase();

  const touchedLists = new Set<HTMLElement>();
  for (const unit of touchedUnits) {
    if (
      unit.tagName.toUpperCase() === "LI" &&
      unit.parentElement &&
      unit.parentElement !== editorEl
    ) {
      touchedLists.add(unit.parentElement);
    } else {
      convertBlockUnit(unit, nextTagName, markers);
    }
  }

  for (const listEl of touchedLists) {
    splitListByTouchedSet(listEl, touchedSet, nextTagName, markers);
  }

  restoreToggleSelection(
    editorEl,
    selection,
    markers,
    savedStartOffset,
    savedEndOffset,
    low,
  );
};

const buildValidatedNotePayload = (
  rawTitle: string,
  rawHtml: string,
  tags: string[],
  isEditing: boolean,
  hasLocalPinEdit: boolean,
  effectiveIsPinned: boolean,
): { payload?: CreateNotePayload | UpdateNotePayload; error?: string } => {
  const trimmedTitle = rawTitle.trim();
  if (!trimmedTitle) {
    return { error: "Title is required." };
  }

  const sanitizedHtml = DOMPurify.sanitize(rawHtml, EDITOR_SANITIZE_CONFIG);
  const plainCheck = DOMPurify.sanitize(sanitizedHtml, { ALLOWED_TAGS: [] })
    .replace(/\s+/g, " ")
    .trim();

  if (!plainCheck) {
    return { error: "Note content is required." };
  }
  if (sanitizedHtml.length > 50000) {
    return { error: "Content cannot exceed 50,000 characters." };
  }

  if (isEditing) {
    return {
      payload: {
        title: trimmedTitle,
        content: sanitizedHtml,
        tags,
        ...(hasLocalPinEdit ? { isPinned: effectiveIsPinned } : {}),
      },
    };
  }
  return {
    payload: {
      title: trimmedTitle,
      content: sanitizedHtml,
      tags,
      isPinned: effectiveIsPinned,
    },
  };
};

const restoreToggleSelection = (
  editorEl: HTMLDivElement,
  selection: Selection,
  markers: SelectionBoundaryMarkers,
  startOffset: number,
  endOffset: number,
  fallbackIndex: number,
): void => {
  const restoredRange = document.createRange();
  try {
    restoredRange.setStart(
      markers.startContainer,
      Math.min(
        startOffset,
        markers.startContainer.childNodes.length ||
          (markers.startContainer.textContent?.length ?? 0),
      ),
    );
    restoredRange.setEnd(
      markers.endContainer,
      Math.min(
        endOffset,
        markers.endContainer.childNodes.length ||
          (markers.endContainer.textContent?.length ?? 0),
      ),
    );
    selection.removeAllRanges();
    selection.addRange(restoredRange);
  } catch {
    const fallbackBlock =
      editorEl.children[fallbackIndex] ?? editorEl.firstElementChild;
    if (fallbackBlock) {
      restoredRange.selectNodeContents(fallbackBlock);
      restoredRange.collapse(false);
      selection.removeAllRanges();
      selection.addRange(restoredRange);
    }
  }
};

const insertLinkAnchorAtSelection = (
  selection: Selection | null,
  savedRange: Range | null,
  url: string,
  fallbackCreateLink: (trimmedUrl: string) => void,
): void => {
  if (!savedRange || !selection) {
    fallbackCreateLink(url);
    return;
  }

  selection.removeAllRanges();
  selection.addRange(savedRange);

  if (!savedRange.collapsed) {
    fallbackCreateLink(url);
    return;
  }

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.textContent = url;
  const spaceNode = document.createTextNode(" ");
  savedRange.insertNode(spaceNode);
  savedRange.insertNode(anchor);
  savedRange.setStartAfter(spaceNode);
  savedRange.collapse(true);
};

const getToolbarButtonClass = (
  isActive: boolean,
  extraClass = "",
): string => {
  const baseClass =
    "px-2.5 py-1 rounded-lg text-xs transition cursor-pointer disabled:opacity-50";
  const stateClass = isActive
    ? "bg-[var(--accent-amber)]/20 text-[var(--accent-amber)]"
    : "hover:bg-[var(--bg-surface)] text-[var(--text-primary)]";
  return extraClass
    ? `${baseClass} ${extraClass} ${stateClass}`
    : `${baseClass} ${stateClass}`;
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
  const [localPinned, setLocalPinned] = useState(note?.isPinned ?? false);
  const [hasLocalPinEdit, setHasLocalPinEdit] = useState(false);
  const effectiveIsPinned = hasLocalPinEdit
    ? localPinned
    : (note?.isPinned ?? localPinned);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [linkBarOpen, setLinkBarOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("https://");
  const [activeFormats, setActiveFormats] = useState<ActiveFormats>(
    DEFAULT_ACTIVE_FORMATS,
  );

  const editorRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const htmlContentRef = useRef<string>(
    DOMPurify.sanitize(note?.content ?? "", EDITOR_SANITIZE_CONFIG),
  );

  const refreshActiveFormats = () => {
    const editorEl = editorRef.current;
    const selection = window.getSelection();
    if (
      !editorEl ||
      !selection ||
      selection.rangeCount === 0 ||
      !editorEl.contains(selection.anchorNode)
    ) {
      return;
    }

    setActiveFormats({
      bold: queryCommandSafe("bold"),
      italic: queryCommandSafe("italic"),
      underline: queryCommandSafe("underline"),
      unorderedList: queryCommandSafe("insertUnorderedList"),
      orderedList: queryCommandSafe("insertOrderedList"),
      blockTag: detectSelectionBlockTag(editorEl, selection),
    });
  };

  const ensureRootParagraph = () => {
    const el = editorRef.current;
    if (!el) {
      return;
    }
    const raw = el.innerHTML.trim();
    if (raw === "" || raw === "<br>") {
      el.innerHTML = "<p><br></p>";
      const selection = window.getSelection();
      const firstParagraph = el.firstChild;
      if (selection && firstParagraph) {
        const range = document.createRange();
        range.setStart(firstParagraph, 0);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
  };

  useEffect(() => {
    execEditorCommand("defaultParagraphSeparator", "p");
    const el = editorRef.current;
    if (el) {
      const sanitized = htmlContentRef.current.trim();
      el.innerHTML = sanitized || "<p><br></p>";
      normalizeEditorBlocks(el);
      htmlContentRef.current = el.innerHTML;
    }
  }, []);

  const syncEditorContent = () => {
    if (editorRef.current) {
      htmlContentRef.current = editorRef.current.innerHTML;
    }
  };

  const handleEditorInput = () => {
    if (isSaving) {
      return;
    }
    ensureRootParagraph();
    syncEditorContent();
    refreshActiveFormats();
  };

  const normalizeWithSelection = (editorEl: HTMLDivElement): void => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      normalizeEditorBlocks(editorEl);
      return;
    }

    const activeRange = selection.getRangeAt(0);
    const startContainer = activeRange.startContainer;
    const startOffset = activeRange.startOffset;
    const endContainer = activeRange.endContainer;
    const endOffset = activeRange.endOffset;

    normalizeEditorBlocks(editorEl);

    if (
      editorEl.contains(startContainer) &&
      editorEl.contains(endContainer)
    ) {
      try {
        const restored = document.createRange();
        restored.setStart(startContainer, startOffset);
        restored.setEnd(endContainer, endOffset);
        selection.removeAllRanges();
        selection.addRange(restored);
      } catch {
        // Ignore offset edge cases on detached wrappers
      }
    }
  };

  const applyFormat = (command: string, value?: string) => {
    const editorEl = editorRef.current;
    if (!editorEl || isSaving) {
      return;
    }
    editorEl.focus();
    ensureRootParagraph();
    execEditorCommand("defaultParagraphSeparator", "p");
    execEditorCommand(command, value);
    normalizeWithSelection(editorEl);
    syncEditorContent();
    refreshActiveFormats();
  };

  const toggleBlockFormat = (targetTag: "H2" | "BLOCKQUOTE" | "PRE") => {
    const editorEl = editorRef.current;
    if (!editorEl || isSaving) {
      return;
    }

    const selection = focusEditorPreservingSelection(
      editorEl,
      ensureRootParagraph,
    );
    normalizeWithSelection(editorEl);

    if (selection && selection.rangeCount > 0) {
      applyToggleBlockUnits(editorEl, selection, targetTag);
    }

    syncEditorContent();
    refreshActiveFormats();
  };

  const openLinkBar = () => {
    if (isSaving) {
      return;
    }
    const selection = window.getSelection();
    if (
      selection &&
      selection.rangeCount > 0 &&
      editorRef.current?.contains(selection.anchorNode)
    ) {
      savedRangeRef.current = selection.getRangeAt(0).cloneRange();
    } else {
      savedRangeRef.current = null;
    }
    setLinkUrl("https://");
    setErrorMessage(null);
    setLinkBarOpen((prev) => !prev);
  };

  const applyLinkUrl = () => {
    const trimmed = linkUrl.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      setErrorMessage("Links must start with http:// or https://");
      return;
    }

    editorRef.current?.focus();
    insertLinkAnchorAtSelection(
      window.getSelection(),
      savedRangeRef.current,
      trimmed,
      (url) => execEditorCommand("createLink", url),
    );

    syncEditorContent();
    refreshActiveFormats();
    savedRangeRef.current = null;
    setLinkBarOpen(false);
    setErrorMessage(null);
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

    syncEditorContent();
    const { payload, error } = buildValidatedNotePayload(
      title,
      htmlContentRef.current,
      tags,
      isEditing,
      hasLocalPinEdit,
      effectiveIsPinned,
    );
    if (!payload) {
      setErrorMessage(error ?? "Unable to validate note.");
      return;
    }

    try {
      await onSave(payload, note?._id);
      setHasLocalPinEdit(false);
      setLocalPinned(effectiveIsPinned);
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
            disabled={isSaving}
            onClick={() => {
              setLocalPinned(!effectiveIsPinned);
              setHasLocalPinEdit(true);
            }}
            aria-pressed={effectiveIsPinned}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              effectiveIsPinned
                ? "border-[var(--accent-amber)] bg-[var(--accent-amber)]/15 text-[var(--accent-amber)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <PinIcon filled={effectiveIsPinned} className="w-3.5 h-3.5" />
            <span>{effectiveIsPinned ? "Pinned" : "Pin"}</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Close editor"
            className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50 transition cursor-pointer"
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
              disabled={isSaving}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title..."
              className="w-full bg-transparent text-xl font-semibold tracking-tight text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/50 focus:outline-none disabled:opacity-60"
            />
          </div>

          <div
            role="toolbar"
            aria-label="Rich text formatting"
            className="flex flex-wrap items-center gap-1 p-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]"
          >
            <button
              type="button"
              disabled={isSaving}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleBlockFormat("H2")}
              aria-pressed={activeFormats.blockTag === "H2"}
              className={getToolbarButtonClass(
                activeFormats.blockTag === "H2",
                "font-semibold",
              )}
            >
              H2
            </button>
            <button
              type="button"
              disabled={isSaving}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyFormat("bold")}
              aria-pressed={activeFormats.bold}
              className={getToolbarButtonClass(activeFormats.bold, "font-bold")}
            >
              B
            </button>
            <button
              type="button"
              disabled={isSaving}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyFormat("italic")}
              aria-pressed={activeFormats.italic}
              className={getToolbarButtonClass(
                activeFormats.italic,
                "italic font-serif",
              )}
            >
              I
            </button>
            <button
              type="button"
              disabled={isSaving}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyFormat("underline")}
              aria-pressed={activeFormats.underline}
              className={getToolbarButtonClass(
                activeFormats.underline,
                "underline",
              )}
            >
              U
            </button>
            <button
              type="button"
              disabled={isSaving}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyFormat("insertUnorderedList")}
              aria-pressed={activeFormats.unorderedList}
              className={getToolbarButtonClass(activeFormats.unorderedList)}
            >
              &bull; List
            </button>
            <button
              type="button"
              disabled={isSaving}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyFormat("insertOrderedList")}
              aria-pressed={activeFormats.orderedList}
              className={getToolbarButtonClass(activeFormats.orderedList)}
            >
              1. List
            </button>
            <button
              type="button"
              disabled={isSaving}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleBlockFormat("BLOCKQUOTE")}
              aria-pressed={activeFormats.blockTag === "BLOCKQUOTE"}
              className={getToolbarButtonClass(
                activeFormats.blockTag === "BLOCKQUOTE",
              )}
            >
              &ldquo; Quote
            </button>
            <button
              type="button"
              disabled={isSaving}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleBlockFormat("PRE")}
              aria-pressed={activeFormats.blockTag === "PRE"}
              className={getToolbarButtonClass(
                activeFormats.blockTag === "PRE",
                "font-mono-code",
              )}
            >
              &lt;/&gt;
            </button>
            <button
              type="button"
              disabled={isSaving}
              onMouseDown={(e) => e.preventDefault()}
              onClick={openLinkBar}
              aria-pressed={linkBarOpen}
              className={getToolbarButtonClass(linkBarOpen)}
            >
              Link
            </button>
          </div>

          {linkBarOpen && (
            <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
              <label htmlFor="note-link-url" className="sr-only">
                Link URL
              </label>
              <input
                id="note-link-url"
                type="url"
                disabled={isSaving}
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyLinkUrl();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setLinkBarOpen(false);
                  }
                }}
                placeholder="https://example.com"
                className="flex-1 min-w-[180px] rounded-lg px-2.5 py-1.5 text-xs bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-amber)] disabled:opacity-60"
              />
              <button
                type="button"
                disabled={isSaving}
                onClick={applyLinkUrl}
                className="px-3 py-1.5 rounded-lg bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Apply
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setLinkBarOpen(false)}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          )}

          <div>
            <label htmlFor="note-content-editor" className="sr-only">
              Note Content
            </label>
            <div
              id="note-content-editor"
              ref={editorRef}
              contentEditable={!isSaving}
              suppressContentEditableWarning
              role="textbox"
              tabIndex={isSaving ? -1 : 0}
              aria-multiline="true"
              aria-disabled={isSaving}
              aria-label="Note Content"
              onFocus={ensureRootParagraph}
              onInput={handleEditorInput}
              onKeyUp={refreshActiveFormats}
              onMouseUp={refreshActiveFormats}
              className={`flownote-rich-content min-h-[220px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] p-4 text-sm leading-relaxed text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-amber)] focus:ring-2 focus:ring-[var(--accent-amber)]/20 ${isSaving ? "opacity-60 cursor-not-allowed" : ""}`}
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
                disabled={isSaving}
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleTagKeyDown}
                placeholder="Add a tag and press Enter..."
                className="flex-1 rounded-lg px-3 py-1.5 text-xs bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-[var(--accent-amber)] disabled:opacity-60"
              />
              <button
                type="button"
                disabled={isSaving}
                onClick={addTag}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:border-[var(--accent-amber)] text-xs font-medium text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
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
                      disabled={isSaving}
                      onClick={() => removeTag(tag)}
                      aria-label={`Remove tag ${tag}`}
                      className="text-[var(--text-muted)] hover:text-[var(--text-danger)] cursor-pointer disabled:opacity-50"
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
            disabled={isSaving}
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] transition cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2 rounded-lg bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-[var(--accent-fg)] text-xs font-semibold transition cursor-pointer"
          >
            {getSaveButtonLabel(isSaving, isEditing)}
          </button>
        </div>
      </form>
    </section>
  );
}