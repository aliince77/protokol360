import { api } from "./api";

export interface Contact {
  id: number;
  first_name: string;
  last_name: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
  mobile_phone: string | null;
  institution: number | null;
  institution_name: string | null;
}

export async function getContacts(): Promise<Contact[]> {
  const response = await api.get<Contact[]>("/contacts/");

  return response.data;
}
