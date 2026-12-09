import { api } from "./api";
import { downloadReportBlob, type ExportFormat } from "./auditlogs";
import {
  unwrapPaginatedResults,
  type PaginatedResponse,
} from "@/lib/pagination";

export interface Contact {
  id: number;
  first_name: string;
  last_name: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
  mobile_phone: string | null;
  notes: string | null;
  is_favorite: boolean;
  is_active: boolean;
  category: number | null;
  category_name?: string | null;
  owner_institution: number | null;
  institution_name: string | null;
}

export interface ContactOption {
  id: number;
  name: string;
  is_active?: boolean;
}

export interface ContactOptions {
  institutions: ContactOption[];
  categories: ContactOption[];
}

export type ContactOptionType = "institution" | "category";

export interface ContactPayload {
  first_name: string;
  last_name: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
  mobile_phone: string | null;
  notes: string | null;
  is_favorite: boolean;
  is_active: boolean;
  category: number | null;
  institution_name: string | null;
  owner_institution?: number | null;
}

export async function getContacts(): Promise<Contact[]> {
  const response = await api.get<PaginatedResponse<Contact> | Contact[]>(
    "/contacts/",
    { params: { page_size: 200 } }
  );

  return unwrapPaginatedResults(response.data);
}

export async function getContactsPage(params?: {
  page?: number;
  page_size?: number;
  search?: string;
  category?: number;
  is_favorite?: boolean;
  ordering?: string;
}): Promise<PaginatedResponse<Contact>> {
  const response = await api.get<PaginatedResponse<Contact>>("/contacts/", {
    params,
  });

  return response.data;
}

export async function getContactOptions(): Promise<ContactOptions> {
  const response = await api.get<ContactOptions>("/contacts/options/");

  return response.data;
}

export async function createContactOption(
  type: ContactOptionType,
  name: string
): Promise<ContactOption> {
  const response = await api.post<ContactOption>("/contacts/options/", {
    type,
    name,
  });

  return response.data;
}

export async function createContact(payload: ContactPayload): Promise<Contact> {
  const response = await api.post<Contact>("/contacts/", payload);

  return response.data;
}

export async function updateContact(
  id: number,
  payload: ContactPayload
): Promise<Contact> {
  const response = await api.patch<Contact>(`/contacts/${id}/`, payload);

  return response.data;
}

export async function deleteContact(id: number): Promise<void> {
  await api.delete(`/contacts/${id}/`);
}

export async function toggleContactFavorite(
  id: number,
  isFavorite: boolean
): Promise<Contact> {
  const response = await api.patch<Contact>(`/contacts/${id}/`, {
    is_favorite: isFavorite,
  });

  return response.data;
}

export async function downloadContactsReport(
  params: {
    search?: string;
    category?: number;
    is_favorite?: boolean;
    ordering?: string;
  } = {},
  format: ExportFormat = "xlsx"
): Promise<void> {
  return downloadReportBlob(
    "/contacts/export/",
    params,
    "rehber",
    format
  );
}

export interface ContactCategoryItem {
  id: number;
  name: string;
  contact_count: number;
}

export async function getContactCategories(): Promise<ContactCategoryItem[]> {
  const response = await api.get<
    PaginatedResponse<ContactCategoryItem> | ContactCategoryItem[]
  >("/contacts/categories/");

  return unwrapPaginatedResults(response.data);
}

export async function createContactCategory(
  name: string
): Promise<ContactCategoryItem> {
  const response = await api.post<ContactCategoryItem>(
    "/contacts/categories/",
    { name }
  );

  return response.data;
}

export async function updateContactCategory(
  id: number,
  name: string
): Promise<ContactCategoryItem> {
  const response = await api.patch<ContactCategoryItem>(
    `/contacts/categories/${id}/`,
    { name }
  );

  return response.data;
}

export async function deleteContactCategory(id: number): Promise<void> {
  await api.delete(`/contacts/categories/${id}/`);
}
