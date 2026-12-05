import { api } from "./api";
import type { PaginatedResponse } from "@/lib/pagination";

export interface Institution {
  id: number;
  name: string;
  short_name: string;
  phone: string;
  email: string;
  address: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InstitutionPayload {
  name: string;
  short_name?: string;
  phone?: string;
  email?: string;
  address?: string;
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
