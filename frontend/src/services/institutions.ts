import { api } from "./api";
import { downloadReportBlob, type ExportFormat } from "./auditlogs";
import type { PaginatedResponse } from "@/lib/pagination";

export interface Institution {
  id: number;
  name: string;
  short_name: string;
  phone: string;
  landline_1: string;
  landline_2: string;
  email: string;
  address: string;
  manager_first_name: string;
  manager_last_name: string;
  manager_title: string;
  manager_phone: string;
  manager_email: string;
  sysadmin_first_name: string;
  sysadmin_last_name: string;
  sysadmin_title: string;
  sysadmin_phone: string;
  sysadmin_email: string;
  email_warnings?: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InstitutionPayload {
  name: string;
  short_name?: string;
  phone?: string;
  landline_1?: string;
  landline_2?: string;
  email?: string;
  address?: string;
  manager_first_name?: string;
  manager_last_name?: string;
  manager_title?: string;
  manager_phone?: string;
  manager_email?: string;
  manager_password?: string;
  sysadmin_first_name?: string;
  sysadmin_last_name?: string;
  sysadmin_title?: string;
  sysadmin_phone?: string;
  sysadmin_email?: string;
  sysadmin_password?: string;
  is_active?: boolean;
}

export async function getInstitutionsPage(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  is_active?: boolean;
}): Promise<PaginatedResponse<Institution>> {
  const response = await api.get<PaginatedResponse<Institution>>(
    "/institutions/",
    { params }
  );
  return response.data;
}

export async function createInstitution(
  payload: InstitutionPayload
): Promise<Institution> {
  const response = await api.post<Institution>("/institutions/", payload);
  return response.data;
}

export async function updateInstitution(
  id: number,
  payload: Partial<InstitutionPayload>
): Promise<Institution> {
  const response = await api.patch<Institution>(
    `/institutions/${id}/`,
    payload
  );
  return response.data;
}

export async function deactivateInstitution(id: number): Promise<void> {
  await api.delete(`/institutions/${id}/`);
}

export async function downloadInstitutionsReport(
  params: { search?: string; is_active?: boolean } = {},
  format: ExportFormat = "xlsx"
): Promise<void> {
  return downloadReportBlob(
    "/institutions/export/",
    params,
    "kurumlar",
    format
  );
}
