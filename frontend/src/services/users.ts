import { api } from "./api";
import {
  unwrapPaginatedResults,
  type PaginatedResponse,
} from "@/lib/pagination";

export const APPLICATION_ROLES = [
  "Sistem Yöneticisi",
  "Kurum Yöneticisi",
  "Özel Kalem",
  "Personel",
  "Görüntüleyici",
] as const;

export type ApplicationRole = (typeof APPLICATION_ROLES)[number];

export interface CurrentUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  institution: string | null;
  institution_id: number | null;
  institution_name: string | null;
  title: string;
  phone: string | null;
  mobile_phone: string;
  extension_number: string;
  groups: string[];
  role: ApplicationRole | null;
}

export interface ManagedUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  institution: number | null;
  institution_name: string | null;
  role: ApplicationRole | null;
  groups: string[];
  is_active: boolean;
}

export interface ManagedUserPayload {
  username?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  institution?: number | null;
  role_assignment?: ApplicationRole;
  is_active?: boolean;
  password?: string;
}

export async function getCurrentUser(): Promise<CurrentUser> {
  const response = await api.get<CurrentUser>("/accounts/me/");
  return response.data;
}

export async function getManagedUsers(): Promise<ManagedUser[]> {
  const response = await api.get<
    PaginatedResponse<ManagedUser> | ManagedUser[]
  >("/accounts/users/", { params: { page_size: 200 } });
  return unwrapPaginatedResults(response.data);
}

export async function getManagedUsersPage(params?: {
  page?: number;
  page_size?: number;
}): Promise<PaginatedResponse<ManagedUser>> {
  const response = await api.get<PaginatedResponse<ManagedUser>>(
    "/accounts/users/",
    { params }
  );
  return response.data;
}

export async function createManagedUser(
  payload: ManagedUserPayload
): Promise<ManagedUser> {
  const response = await api.post<ManagedUser>("/accounts/users/", payload);
  return response.data;
}

export async function updateManagedUser(
  id: number,
  payload: ManagedUserPayload
): Promise<ManagedUser> {
  const response = await api.patch<ManagedUser>(
    `/accounts/users/${id}/`,
    payload
  );
  return response.data;
}
