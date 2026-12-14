import { api } from "./api";
import {
  unwrapPaginatedResults,
  type PaginatedResponse,
} from "@/lib/pagination";

export const MEETING_STATUSES = [
  "planned",
  "in_progress",
  "completed",
  "cancelled",
] as const;

export type MeetingStatus = (typeof MEETING_STATUSES)[number];
export type MeetingEntryType = "meeting" | "event";

export interface MeetingParticipant {
  id: number;
  first_name: string;
  last_name: string | null;
  title: string | null;
}

export interface Meeting {
  id: number;
  entry_type: MeetingEntryType;
  title: string;
  institution: number | null;
  institution_name: string | null;
  location: string | null;
  agenda: string | null;
  notes: string | null;
  meeting_date: string;
  start_time: string;
  end_time: string;
  status: MeetingStatus;
  participant_contacts: MeetingParticipant[];
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

export interface MeetingPayload {
  entry_type?: MeetingEntryType;
  title: string;
  institution?: number | null;
  location: string;
  agenda: string;
  notes: string;
  meeting_date: string;
  start_time: string;
  end_time: string;
  status: MeetingStatus;
  participants?: number[];
}

export async function getMeetings(): Promise<Meeting[]> {
  const response = await api.get<PaginatedResponse<Meeting> | Meeting[]>(
    "/meetings/",
    { params: { page_size: 200 } }
  );
  return unwrapPaginatedResults(response.data);
}

export async function getMeetingsPage(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  entry_type?: MeetingEntryType;
  status?: MeetingStatus | "active";
}): Promise<PaginatedResponse<Meeting>> {
  const response = await api.get<PaginatedResponse<Meeting>>("/meetings/", {
    params,
  });
  return response.data;
}

export async function getMeeting(id: number): Promise<Meeting> {
  const response = await api.get<Meeting>(`/meetings/${id}/`);
  return response.data;
}

export async function createMeeting(
  payload: MeetingPayload
): Promise<Meeting> {
  const response = await api.post<Meeting>("/meetings/", payload);
  return response.data;
}

export async function updateMeeting(
  id: number,
  payload: Partial<MeetingPayload>
): Promise<Meeting> {
  const response = await api.patch<Meeting>(`/meetings/${id}/`, payload);
  return response.data;
}

export async function cancelMeeting(id: number): Promise<Meeting> {
  const response = await api.post<Meeting>(`/meetings/${id}/cancel/`);
  return response.data;
}

export async function getMeetingLocations(): Promise<string[]> {
  const response = await api.get<string[]>("/meetings/locations/");
  return response.data;
}
