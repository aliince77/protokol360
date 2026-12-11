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
  const allContacts: Contact[] = [];
  let page = 1;
  const maxPages = 50;

  while (page <= maxPages) {
    const response = await api.get<PaginatedResponse<Contact> | Contact[]>(
      "/contacts/",
      { params: { page, page_size: 200 } }
    );
    const data = response.data;
    if (Array.isArray(data)) {
      allContacts.push(...data);
      break;
    }
    allContacts.push(...(data.results ?? []));
    if (!data.next) {
      break;
    }
    page += 1;
  }

  return allContacts;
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

export type ImportColumnTarget =
  | "ignore"
  | "first_name"
  | "last_name"
  | "full_name"
  | "title"
  | "institution_name"
  | "category_name"
  | "phone"
  | "mobile_phone"
  | "any_phone"
  | "email"
  | "notes";

export interface ContactImportPreviewRow {
  row_number: number;
  first_name: string;
  last_name: string;
  title: string;
  institution_name: string;
  category_name: string;
  phone: string;
  mobile_phone: string;
  email: string;
  notes: string;
  status: "ready" | "duplicate" | "warning";
  warning: string | null;
  duplicate_contact_id: number | null;
  selected: boolean;
}

export interface ContactImportPreviewResponse {
  headers: string[];
  mapping: ImportColumnTarget[];
  rows: ContactImportPreviewRow[];
  summary: {
    total: number;
    ready: number;
    duplicates: number;
    warnings: number;
  };
}

export interface ContactImportCommitResponse {
  created: number;
  updated: number;
  skipped: number;
}

export async function downloadContactsImportTemplate(): Promise<void> {
  const response = await api.get<Blob>("/contacts/import-template/", {
    responseType: "blob",
  });
  const blobUrl = window.URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = "rehber_sablon.xlsx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
}

export async function previewContactsImport(
  file: File,
  mapping?: ImportColumnTarget[],
  ownerInstitution?: number | null
): Promise<ContactImportPreviewResponse> {
  const formData = new FormData();
  formData.append("file", file);
  if (mapping) {
    formData.append("mapping", JSON.stringify(mapping));
  }
  if (ownerInstitution) {
    formData.append("owner_institution", String(ownerInstitution));
  }
  const response = await api.post<ContactImportPreviewResponse>(
    "/contacts/import-preview/",
    formData,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return response.data;
}

export async function commitContactsImport(payload: {
  rows: ContactImportPreviewRow[];
  duplicate_mode: "skip" | "update";
  default_category: number | null;
  owner_institution?: number | null;
}): Promise<ContactImportCommitResponse> {
  const response = await api.post<ContactImportCommitResponse>(
    "/contacts/import-commit/",
    payload
  );
  return response.data;
}
