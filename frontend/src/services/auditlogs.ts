import { type PaginatedResponse } from "@/lib/pagination";
import { api } from "./api";

export type AuditAction = "create" | "update" | "delete" | "login" | "logout";

export interface AuditLogEntry {
  id: number;
  user: number | null;
  user_name: string;
  user_email: string;
  institution: number | null;
  institution_name: string;
  action: AuditAction;
  model_name: string;
  object_id: string;
  object_repr: string;
  description: string | null;
  ip_address: string | null;
  user_agent: string;
  created_at: string;
}

export interface UserActivitySummary {
  user_id: number;
  user_name: string;
  username: string;
  role: string;
  institution_name: string;
  last_seen_at: string | null;
  first_activity: string | null;
  last_activity: string | null;
  total_actions: number;
  login_count: number;
  ip_addresses: string[];
}

export interface AuditLogQueryParams {
  page?: number;
  page_size?: number;
  institution?: string;
  action?: string;
  model_name?: string;
  date_from?: string;
  date_to?: string;
  search?: string;
}

function cleanParams(params: AuditLogQueryParams) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ""
    )
  );
}

export async function getAuditLogs(
  params: AuditLogQueryParams = {}
): Promise<PaginatedResponse<AuditLogEntry>> {
  const response = await api.get<PaginatedResponse<AuditLogEntry>>(
    "/auditlogs/",
    { params: cleanParams(params) }
  );
  return response.data;
}

export async function getUserActivitySummary(
  params: Pick<AuditLogQueryParams, "institution" | "date_from" | "date_to"> = {}
): Promise<UserActivitySummary[]> {
  const response = await api.get<{ results: UserActivitySummary[] }>(
    "/auditlogs/activity-summary/",
    { params: cleanParams(params) }
  );
  return response.data.results;
}

export async function downloadAuditLogsCsv(
  params: Omit<AuditLogQueryParams, "page" | "page_size"> = {}
): Promise<void> {
  const response = await api.get<Blob>("/auditlogs/export/", {
    params: cleanParams(params),
    responseType: "blob",
  });
  const blob = new Blob([response.data], { type: "text/csv;charset=utf-8;" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "denetim-kayitlari.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
