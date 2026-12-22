import { api } from "../../src/services/api";
import { noteService } from "../../src/services/note.service";
import type {
  DeleteNoteResponse,
  NoteItem,
  PaginatedNotesResponse,
  SingleNoteResponse,
} from "../../src/types/note.types";

const sampleNote: NoteItem = {
  _id: "note-1",
  userId: "user-1",
  title: "Sprint Checklist",
  content: "<p>Write frontend unit tests</p>",
  tags: ["testing", "react"],
  isPinned: true,
  isArchived: false,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-21T10:00:00.000Z",
};

describe("noteService", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("sends default pagination params and omits empty search/tag values on getNotes", async () => {
    try {
      const payload: PaginatedNotesResponse = {
        success: true,
        message: "Notes fetched successfully",
        data: {
          notes: [sampleNote],
          pagination: {
            totalCount: 1,
            totalPages: 1,
            currentPage: 1,
            limit: 12,
            hasNextPage: false,
            hasPrevPage: false,
          },
        },
      };

      const getSpy = jest.spyOn(api, "get").mockResolvedValueOnce({ data: payload });
      const controller = new AbortController();

      const result = await noteService.getNotes(
        { search: "   ", tag: "", isPinned: false },
        controller.signal,
      );

      expect(getSpy).toHaveBeenCalledWith("/notes", {
        params: {
          page: 1,
          limit: 12,
          isArchived: false,
          sortBy: "updatedAt",
          orderBy: "desc",
          isPinned: false,
        },
        signal: controller.signal,
      });
      expect(result.notes).toEqual([sampleNote]);
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("forwards trimmed search, tag, sorting options, and page params on getNotes", async () => {
    try {
      const payload: PaginatedNotesResponse = {
        success: true,
        message: "Notes fetched successfully",
        data: {
          notes: [],
          pagination: {
            totalCount: 0,
            totalPages: 0,
            currentPage: 2,
            limit: 20,
            hasNextPage: false,
            hasPrevPage: true,
          },
        },
      };

      const getSpy = jest.spyOn(api, "get").mockResolvedValueOnce({ data: payload });

      await noteService.getNotes({
        page: 2,
        limit: 20,
        search: "  c++  ",
        tag: " work ",
        isArchived: true,
        sortBy: "title",
        orderBy: "asc",
      });

      expect(getSpy).toHaveBeenCalledWith("/notes", {
        params: {
          page: 2,
          limit: 20,
          isArchived: true,
          sortBy: "title",
          orderBy: "asc",
          search: "c++",
          tag: "work",
        },
        signal: undefined,
      });
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });

  it("fetches, creates, updates, and deletes individual notes cleanly", async () => {
    try {
      const singleResponse: SingleNoteResponse = {
        success: true,
        message: "OK",
        data: { note: sampleNote },
      };
      const deleteResponse: DeleteNoteResponse = {
        success: true,
        message: "Note deleted successfully",
      };

      const getSpy = jest.spyOn(api, "get").mockResolvedValueOnce({ data: singleResponse });
      const postSpy = jest.spyOn(api, "post").mockResolvedValueOnce({ data: singleResponse });
      const patchSpy = jest.spyOn(api, "patch").mockResolvedValueOnce({ data: singleResponse });
      const deleteSpy = jest.spyOn(api, "delete").mockResolvedValueOnce({ data: deleteResponse });

      const fetched = await noteService.getNoteById("note-1");
      expect(getSpy).toHaveBeenCalledWith("/notes/note-1");
      expect(fetched.note._id).toBe("note-1");

      const created = await noteService.createNote({
        title: "Sprint Checklist",
        content: "<p>Write frontend unit tests</p>",
        tags: ["testing"],
        isPinned: true,
      });
      expect(postSpy).toHaveBeenCalledWith("/notes", {
        title: "Sprint Checklist",
        content: "<p>Write frontend unit tests</p>",
        tags: ["testing"],
        isPinned: true,
      });
      expect(created.note.title).toBe("Sprint Checklist");

      const updated = await noteService.updateNote("note-1", { isArchived: true });
      expect(patchSpy).toHaveBeenCalledWith("/notes/note-1", { isArchived: true });
      expect(updated.note._id).toBe("note-1");

      const deleted = await noteService.deleteNote("note-1");
      expect(deleteSpy).toHaveBeenCalledWith("/notes/note-1");
      expect(deleted.success).toBe(true);
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error(String(error), { cause: error });
    }
  });
});
