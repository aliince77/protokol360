import { api } from "./api";
import type { PaginatedResponse } from "@/lib/pagination";

export type OfficialNotePriority = "normal" | "urgent";

export interface OfficialNote {
  id: number;
  title: string;
  content: string;
  institution: number | null;
  institution_name: string | null;
  created_by: number | null;
  created_by_name: string | null;
  related_contact: number | null;
  related_contact_name: string | null;
  related_meeting: number | null;
  related_meeting_title: string | null;
  priority: OfficialNotePriority;
  is_pinned: boolean;
  is_resolved: boolean;
  resolved_at: string | null;
  resolution_note?: string;
  remind_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OfficialNotePayload {
  title: string;
  content: string;
  priority: OfficialNotePriority;
  is_pinned?: boolean;
  remind_at?: string | null;
}

export async function getOfficialNotesPage(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  priority?: OfficialNotePriority;
  is_resolved?: boolean;
}): Promise<PaginatedResponse<OfficialNote>> {
  const response = await api.get<PaginatedResponse<OfficialNote>>(
    "/official-notes/",
    { params }
  );
  return response.data;
}

export async function getOfficialNote(id: number): Promise<OfficialNote> {
  const response = await api.get<OfficialNote>(`/official-notes/${id}/`);
  return response.data;
}

export async function createOfficialNote(
  payload: OfficialNotePayload
): Promise<OfficialNote> {
  const response = await api.post<OfficialNote>("/official-notes/", payload);
  return response.data;
}

export async function updateOfficialNote(
  id: number,
  payload: Partial<OfficialNotePayload>
): Promise<OfficialNote> {
  const response = await api.patch<OfficialNote>(
    `/official-notes/${id}/`,
    payload
  );
  return response.data;
}

export async function toggleOfficialNotePin(id: number): Promise<OfficialNote> {
  const response = await api.post<OfficialNote>(
    `/official-notes/${id}/toggle-pin/`
  );
  return response.data;
}

export async function toggleOfficialNoteResolve(
  id: number,
  resolutionNote?: string
): Promise<OfficialNote> {
  const response = await api.post<OfficialNote>(
    `/official-notes/${id}/toggle-resolve/`,
    resolutionNote ? { resolution_note: resolutionNote } : undefined
  );
  return response.data;
}

export async function deleteOfficialNote(id: number): Promise<void> {
  await api.delete(`/official-notes/${id}/`);
}
