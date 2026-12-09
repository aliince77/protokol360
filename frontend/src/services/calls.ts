import { api } from "./api";
import { downloadReportBlob, type ExportFormat } from "./auditlogs";
import type { PaginatedResponse } from "@/lib/pagination";

export type CallType = "incoming" | "outgoing";
export type CallStatus = "completed" | "pending" | "callback";

export interface CallLog {
  id: number;
  contact: number;
  contact_name: string | null;
  contact_phone: string | null;
  created_by: number | null;
  created_by_name: string | null;
  owner_institution: number | null;
  call_type: CallType;
  status: CallStatus;
  subject: string | null;
  note: string | null;
  callback_at: string | null;
  created_at: string;
}

export interface CallLogPayload {
  contact: number;
  call_type: CallType;
  status: CallStatus;
  subject?: string | null;
  note?: string | null;
  callback_at?: string | null;
}

export async function getCallsPage(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  call_type?: CallType;
  status?: CallStatus;
  ordering?: string;
}): Promise<PaginatedResponse<CallLog>> {
  const response = await api.get<PaginatedResponse<CallLog>>("/calls/", {
    params,
  });
  return response.data;
}

export async function createCallLog(payload: CallLogPayload): Promise<CallLog> {
  const response = await api.post<CallLog>("/calls/", payload);
  return response.data;
}

export async function updateCallLog(
  id: number,
  payload: Partial<CallLogPayload>
): Promise<CallLog> {
  const response = await api.patch<CallLog>(`/calls/${id}/`, payload);
  return response.data;
}

export async function completeCallLog(id: number): Promise<CallLog> {
  const response = await api.post<CallLog>(`/calls/${id}/complete/`);
  return response.data;
}

export async function deleteCallLog(id: number): Promise<void> {
  await api.delete(`/calls/${id}/`);
}

export async function downloadCallsReport(
  params: {
    search?: string;
    call_type?: CallType;
    status?: CallStatus;
    ordering?: string;
  } = {},
  format: ExportFormat = "xlsx"
): Promise<void> {
  return downloadReportBlob("/calls/export/", params, "aramalar", format);
}
