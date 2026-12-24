import { api } from "./api";
import { downloadReportBlob, type ExportFormat } from "./auditlogs";
import {
  unwrapPaginatedResults,
  type PaginatedResponse,
} from "@/lib/pagination";

export type VisitDirection = "incoming" | "outgoing";
export type VisitStatus = "planned" | "completed" | "cancelled";

export interface VisitItem {
  id: number;
  institution: number;
  institution_name: string;
  created_by: number | null;
  created_by_name: string | null;
  contact: number | null;
  direction: VisitDirection;
  direction_label: string;
  visitor_name: string;
  visitor_title: string;
  phone: string;
  guest_count: number;
  visit_date: string;
  visit_time: string | null;
  location: string;
  purpose: string;
  notes: string;
  status: VisitStatus;
  status_label: string;
  created_at: string;
  updated_at: string;
}

export interface VisitPayload {
  direction: VisitDirection;
  contact?: number | null;
  visitor_name: string;
  visitor_title?: string;
  phone?: string;
  guest_count?: number;
  visit_date: string;
  visit_time?: string | null;
  location?: string;
  purpose?: string;
  notes?: string;
  status?: VisitStatus;
}

export interface VisitQueryParams {
  search?: string;
  direction?: VisitDirection;
  status?: VisitStatus;
  visit_date?: string;
}

export async function getVisits(params?: VisitQueryParams): Promise<VisitItem[]> {
  const response = await api.get<PaginatedResponse<VisitItem> | VisitItem[]>(
    "/visits/",
    { params }
  );
  return unwrapPaginatedResults(response.data);
}

export async function createVisit(payload: VisitPayload): Promise<VisitItem> {
  const response = await api.post<VisitItem>("/visits/", payload);
  return response.data;
}

export async function updateVisit(
  id: number,
  payload: Partial<VisitPayload>
): Promise<VisitItem> {
  const response = await api.patch<VisitItem>(`/visits/${id}/`, payload);
  return response.data;
}

export async function deleteVisit(id: number): Promise<void> {
  await api.delete(`/visits/${id}/`);
}

export async function exportVisits(
  format: ExportFormat,
  params?: VisitQueryParams
): Promise<void> {
  await downloadReportBlob(
    "/visits/export/",
    params ? { ...params } : {},
    "ziyaret_misafir",
    format
  );
}
