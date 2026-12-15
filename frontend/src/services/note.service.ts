import { api } from "./api";
import type {
  CreateNotePayload,
  DeleteNoteResponse,
  NotesQueryParams,
  PaginatedNotesResponse,
  SingleNoteResponse,
  UpdateNotePayload,
} from "../types/note.types";

const buildCleanQuery = (params: NotesQueryParams): Record<string, unknown> => {
  const query: Record<string, unknown> = {
    page: params.page ?? 1,
    limit: params.limit ?? 12,
    isArchived: params.isArchived ?? false,
    sortBy: params.sortBy ?? "updatedAt",
    orderBy: params.orderBy ?? "desc",
  };

  const trimmedSearch = params.search?.trim();
  if (trimmedSearch) {
    query.search = trimmedSearch;
  }

  const trimmedTag = params.tag?.trim();
  if (trimmedTag) {
    query.tag = trimmedTag;
  }

  if (typeof params.isPinned === "boolean") {
    query.isPinned = params.isPinned;
  }

  return query;
};

export const noteService = {
  getNotes: async (
    params: NotesQueryParams = {},
    signal?: AbortSignal,
  ): Promise<PaginatedNotesResponse["data"]> => {
    const { data } = await api.get<PaginatedNotesResponse>("/notes", {
      params: buildCleanQuery(params),
      signal,
    });
    return data.data;
  },

  getNoteById: async (noteId: string): Promise<SingleNoteResponse["data"]> => {
    const { data } = await api.get<SingleNoteResponse>(`/notes/${noteId}`);
    return data.data;
  },

  createNote: async (
    payload: CreateNotePayload,
  ): Promise<SingleNoteResponse["data"]> => {
    const { data } = await api.post<SingleNoteResponse>("/notes", payload);
    return data.data;
  },

  updateNote: async (
    noteId: string,
    payload: UpdateNotePayload,
  ): Promise<SingleNoteResponse["data"]> => {
    const { data } = await api.patch<SingleNoteResponse>(
      `/notes/${noteId}`,
      payload,
    );
    return data.data;
  },

  deleteNote: async (noteId: string): Promise<DeleteNoteResponse> => {
    const { data } = await api.delete<DeleteNoteResponse>(`/notes/${noteId}`);
    return data;
  },
};