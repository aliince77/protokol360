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

export interface ScheduleReportItem {
  id: string;
  type: "meeting" | "event" | "task" | "note";
  type_label: string;
  date: string;
  time: string;
  title: string;
  status: string;
  status_label: string;
  detail: string;
}

export interface OperationalReport {
  scope: "system" | "institution" | "personal";
  meetings: {
    total: number;
    meetings_count: number;
    events_count: number;
    planned: number;
    completed: number;
    cancelled: number;
  };
  tasks: {
    total: number;
    pending: number;
    in_progress: number;
    completed: number;
    cancelled: number;
    overdue: number;
  };
  notes: {
    total: number;
    open: number;
    resolved: number;
    urgent: number;
  };
  calls: {
    total: number;
    incoming: number;
    outgoing: number;
    callback: number;
    completed: number;
  };
  task_breakdown: {
    user_name: string;
    total: number;
    completed: number;
    in_progress: number;
    pending: number;
  }[];
  schedule_items: ScheduleReportItem[];
}

export async function getOperationalReport(
  params: Pick<AuditLogQueryParams, "institution" | "date_from" | "date_to"> = {}
): Promise<OperationalReport> {
  const response = await api.get<OperationalReport>(
    "/auditlogs/operational-report/",
    { params: cleanParams(params) }
  );
  return response.data;
}

export type ExportFormat = "csv" | "xlsx";

export async function downloadReportBlob(
  endpoint: string,
  params: Record<string, unknown>,
  filename: string,
  format: ExportFormat
): Promise<void> {
  const response = await api.get<Blob>(endpoint, {
    params: { ...cleanParams(params), export_format: format },
    responseType: "blob",
  });
  const mime =
    format === "xlsx"
      ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : "text/csv;charset=utf-8;";
  const blob = new Blob([response.data], { type: mime });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export async function downloadOperationalScheduleReport(
  params: Pick<AuditLogQueryParams, "institution" | "date_from" | "date_to"> = {},
  format: ExportFormat = "xlsx"
): Promise<void> {
  return downloadReportBlob(
    "/auditlogs/operational-report/export/",
    params,
    "program-raporu",
    format
  );
}

export async function downloadAuditLogsReport(
  params: Omit<AuditLogQueryParams, "page" | "page_size"> = {},
  format: ExportFormat = "xlsx"
): Promise<void> {
  return downloadReportBlob(
    "/auditlogs/export/",
    params,
    "denetim-kayitlari",
    format
  );
}
