import { api } from "./api";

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
  institution: number | null;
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
  institution: number | null;
  owner_institution?: number | null;
}

export async function getContacts(): Promise<Contact[]> {
  const response = await api.get<Contact[]>("/contacts/");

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
