import { api } from "./api";
import type { PaginatedResponse } from "@/lib/pagination";

export type AgendaPriority = "low" | "medium" | "high";

export interface AgendaItem {
  id: number;
  title: string;
  description: string;
  start_datetime: string;
  end_datetime: string | null;
  priority: AgendaPriority;
  meeting: number | null;
  meeting_title: string | null;
  owner_institution: number | null;
  owner_institution_name: string | null;
  completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface AgendaItemPayload {
  title: string;
  description?: string;
  start_datetime: string;
  end_datetime?: string | null;
  priority?: AgendaPriority;
}

export async function getAgendasPage(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  completed?: boolean;
}): Promise<PaginatedResponse<AgendaItem>> {
  const response = await api.get<PaginatedResponse<AgendaItem>>("/agendas/", {
    params,
  });
  return response.data;
}

export async function createAgendaItem(
  payload: AgendaItemPayload
): Promise<AgendaItem> {
  const response = await api.post<AgendaItem>("/agendas/", payload);
  return response.data;
}

export async function updateAgendaItem(
  id: number,
  payload: Partial<AgendaItemPayload>
): Promise<AgendaItem> {
  const response = await api.patch<AgendaItem>(`/agendas/${id}/`, payload);
  return response.data;
}

export async function toggleAgendaItem(id: number): Promise<AgendaItem> {
  const response = await api.post<AgendaItem>(`/agendas/${id}/toggle/`);
  return response.data;
}

export async function deleteAgendaItem(id: number): Promise<void> {
  await api.delete(`/agendas/${id}/`);
}
