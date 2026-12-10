export type NoteSortField = "createdAt" | "updatedAt" | "title";
export type NoteSortOrder = "asc" | "desc";

export interface NoteItem {
  _id: string;
  userId: string;
  title: string;
  content: string;
  tags: string[];
  isPinned: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateNotePayload {
  title: string;
  content: string;
  tags?: string[];
  isPinned?: boolean;
}

export interface UpdateNotePayload {
  title?: string;
  content?: string;
  tags?: string[];
  isPinned?: boolean;
  isArchived?: boolean;
}

export interface NotesQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  tag?: string;
  isPinned?: boolean;
  isArchived?: boolean;
  sortBy?: NoteSortField;
  orderBy?: NoteSortOrder;
}

export interface PaginationMeta {
  totalCount: number;
  totalPages: number;
  currentPage: number;
  limit: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedNotesResponse {
  success: boolean;
  message: string;
  data: {
    notes: NoteItem[];
    pagination: PaginationMeta;
  };
}

export interface SingleNoteResponse {
  success: boolean;
  message: string;
  data: {
    note: NoteItem;
  };
}

export interface DeleteNoteResponse {
  success: boolean;
  message: string;
}