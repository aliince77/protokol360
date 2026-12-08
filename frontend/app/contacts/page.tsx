"use client";

import axios from "axios";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ContactRound, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import { formatPhoneNumber } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ContactDeleteDialog } from "@/components/contacts/contact-delete-dialog";
import { ContactFormDialog } from "@/components/contacts/contact-form-dialog";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { canManageOperationsRole } from "@/services/users";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PaginationControls } from "@/components/ui/pagination-controls";
import {
  createContact,
  createContactOption,
  deleteContact,
  getContactOptions,
  getContactsPage,
  updateContact,
  type Contact,
  type ContactOption,
  type ContactOptionType,
  type ContactOptions,
  type ContactPayload,
} from "@/services/contacts";

function getFullName(contact: Contact) {
  return [contact.first_name, contact.last_name].filter(Boolean).join(" ");
}

function getInitials(contact: Contact) {
  const initials = `${contact.first_name.charAt(0)}${contact.last_name?.charAt(0) ?? ""}`;
  return initials.toLocaleUpperCase("tr-TR") || "K";
}

function compareContacts(first: Contact, second: Contact) {
  return (
    (first.last_name ?? "").localeCompare(second.last_name ?? "", "tr-TR") ||
    first.first_name.localeCompare(second.first_name, "tr-TR")
  );
}

function getErrorMessage(error: unknown, fallback: string) {
  if (!axios.isAxiosError(error)) {
    return fallback;
  }

  const data = error.response?.data;
  if (typeof data !== "object" || data === null) {
    return fallback;
  }

  const detail = "detail" in data ? data.detail : undefined;
  if (typeof detail === "string") {
    return detail;
  }

  const fieldMessage = Object.values(data)
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .find((value): value is string => typeof value === "string");

  return fieldMessage ?? fallback;
}

export default function ContactsPage() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const canManageContacts = canManageOperationsRole(user?.role);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [options, setOptions] = useState<ContactOptions>({
    institutions: [],
    categories: [],
  });
  const [search, setSearch] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formInstance, setFormInstance] = useState(0);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [contactToDelete, setContactToDelete] = useState<Contact | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/auth/login");
      return;
    }

    let isMounted = true;

    async function loadDirectory() {
      try {
        const [contactPage, contactOptions] = await Promise.all([
          getContactsPage({
            page,
            search: search.trim() || undefined,
          }),
          getContactOptions(),
        ]);
        if (isMounted) {
          setContacts(contactPage.results);
          setTotalCount(contactPage.count);
          setOptions(contactOptions);
        }
      } catch (error: unknown) {
        if (!isMounted) {
          return;
        }

        if (axios.isAxiosError(error) && error.response?.status === 401) {
          clearAuthTokens();
          router.replace("/auth/login");
          return;
        }

        setErrorMessage(
          getErrorMessage(
            error,
            "Rehber verileri yüklenemedi. Lütfen tekrar deneyin."
          )
        );
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void loadDirectory();

    return () => {
      isMounted = false;
    };
  }, [router, page, search]);

  function handleUnauthorized(error: unknown) {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      clearAuthTokens();
      router.replace("/auth/login");
      return true;
    }

    return false;
  }

  function handleFormOpenChange(open: boolean) {
    setIsFormOpen(open);
    if (!open) {
      setSelectedContact(null);
      setFormError("");
    }
  }

  function openCreateForm() {
    setSelectedContact(null);
    setFormError("");
    setFormInstance((current) => current + 1);
    setIsFormOpen(true);
  }

  function openEditForm(contact: Contact) {
    setSelectedContact(contact);
    setFormError("");
    setFormInstance((current) => current + 1);
    setIsFormOpen(true);
  }

  function handleDeleteOpenChange(open: boolean) {
    if (isDeleting) {
      return;
    }

    if (!open) {
      setContactToDelete(null);
      setDeleteError("");
    }
  }

  async function handleSaveContact(payload: ContactPayload) {
    setIsSaving(true);
    setFormError("");

    try {
      const savedContact = selectedContact
        ? await updateContact(selectedContact.id, payload)
        : await createContact(payload);

      setContacts((current) =>
        [...current.filter((contact) => contact.id !== savedContact.id), savedContact]
          .sort(compareContacts)
      );
      handleFormOpenChange(false);
    } catch (error: unknown) {
      if (!handleUnauthorized(error)) {
        setFormError(
          getErrorMessage(error, "Kişi kaydedilemedi. Lütfen tekrar deneyin.")
        );
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCreateContactOption(
    type: ContactOptionType,
    name: string
  ): Promise<ContactOption> {
    try {
      const option = await createContactOption(type, name);
      setOptions((current) => {
        const key = type === "institution" ? "institutions" : "categories";
        const existing = current[key];
        if (existing.some((item) => item.id === option.id)) {
          return current;
        }

        return {
          ...current,
          [key]: [...existing, option].sort((first, second) =>
            first.name.localeCompare(second.name, "tr-TR")
          ),
        };
      });
      return option;
    } catch (error: unknown) {
      if (handleUnauthorized(error)) {
        throw new Error("Oturum süreniz sona erdi. Lütfen yeniden giriş yapın.");
      }

      throw new Error(
        getErrorMessage(error, "Yeni kayıt eklenemedi. Lütfen tekrar deneyin.")
      );
    }
  }

  async function handleDeleteContact() {
    if (!contactToDelete) {
      return;
    }

    setIsDeleting(true);
    setDeleteError("");

    try {
      await deleteContact(contactToDelete.id);
      setContacts((current) =>
        current.filter((contact) => contact.id !== contactToDelete.id)
      );
      setContactToDelete(null);
      setDeleteError("");
    } catch (error: unknown) {
      if (!handleUnauthorized(error)) {
        setDeleteError(
          getErrorMessage(error, "Kişi silinemedi. Lütfen tekrar deneyin.")
        );
      }
    } finally {
      setIsDeleting(false);
    }
  }

  const institutionSuggestions = useMemo(
    () =>
      Array.from(
        new Set(
          contacts
            .map((contact) => contact.institution_name?.trim() ?? "")
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b, "tr-TR")),
    [contacts]
  );

  const filteredContacts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("tr-TR");
    if (!query) {
      return contacts;
    }

    return contacts.filter((contact) =>
      [
        getFullName(contact),
        contact.title ?? "",
        contact.institution_name ?? "",
        contact.email ?? "",
        contact.phone ?? "",
        formatPhoneNumber(contact.phone),
        contact.mobile_phone ?? "",
        formatPhoneNumber(contact.mobile_phone),
        options.categories.find((category) => category.id === contact.category)?.name ?? "",
      ].some((value) => value.toLocaleLowerCase("tr-TR").includes(query))
    );
  }, [contacts, options.categories, search]);

  const titleOptions = useMemo(
    () =>
      Array.from(
        new Set(
          contacts
            .map((contact) => contact.title?.trim())
            .filter((title): title is string => Boolean(title))
        )
      ).sort((first, second) => first.localeCompare(second, "tr-TR")),
    [contacts]
  );

  if (isLoading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
          <div className="h-8 w-40 animate-pulse rounded bg-slate-200" />
        </div>
        <Card>
          <CardContent className="space-y-5 py-5">
            <div className="h-10 w-full animate-pulse rounded-lg bg-slate-100" />
            {Array.from({ length: 5 }, (_, index) => (
              <div
                key={index}
                className="h-12 animate-pulse rounded-lg bg-slate-100"
              />
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <Card className="border-red-200">
        <CardHeader>
          <CardTitle className="text-red-800">Rehber yüklenemedi</CardTitle>
          <CardDescription role="alert">{errorMessage}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-[#16877F]">İletişim Yönetimi</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#10243A]">
            Rehber
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Kurumunuzun kişi kayıtlarını tek yerde görüntüleyin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 shadow-sm">
            <ContactRound aria-hidden="true" className="size-4 text-[#16877F]" />
            {totalCount.toLocaleString("tr-TR")} kişi
          </div>
          {canManageContacts && (
            <Button
              className="gap-2"
              onClick={openCreateForm}
              type="button"
            >
              <Plus aria-hidden="true" />
              Yeni kişi
            </Button>
          )}
        </div>
      </header>

      <Card className="overflow-hidden border-slate-200/80 shadow-sm">
        <CardHeader>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-base font-semibold text-slate-900">
                Kişi listesi
              </CardTitle>
              <CardDescription>
                Ad, ünvan, kurum veya telefon numarasına göre arayın.
              </CardDescription>
            </div>
            <div className="relative w-full md:max-w-sm">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
              />
              <Input
                aria-label="Rehberde ara"
                className="h-10 rounded-xl border-slate-200 bg-white pl-9"
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Rehberde ara..."
                type="search"
                value={search}
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          <Table className="min-w-[900px] text-left">
            <TableHeader className="border-y border-slate-100 bg-slate-50/80">
              <TableRow className="hover:bg-transparent">
                <TableHead className="px-6 py-3.5 text-xs font-semibold uppercase tracking-wide text-slate-500" scope="col">
                  Ad Soyad
                </TableHead>
                <TableHead className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-slate-500" scope="col">
                  Ünvan
                </TableHead>
                <TableHead className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-slate-500" scope="col">
                  Kurum
                </TableHead>
                <TableHead className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wide text-slate-500" scope="col">
                  Telefon
                </TableHead>
                <TableHead className="px-6 py-3.5 text-xs font-semibold uppercase tracking-wide text-slate-500" scope="col">
                  Cep Telefonu
                </TableHead>
                {canManageContacts && (
                  <TableHead className="px-6 py-3.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-500" scope="col">
                    İşlemler
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredContacts.map((contact) => (
                <TableRow
                  key={contact.id}
                  className="transition-colors hover:bg-slate-50/80"
                >
                  <TableCell className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-800">
                        {getInitials(contact)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-slate-800">
                          {getFullName(contact)}
                        </span>
                        {!contact.is_active && (
                          <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            Pasif
                          </span>
                        )}
                        {contact.email && (
                          <span className="mt-0.5 block truncate text-xs text-slate-500">
                            {contact.email}
                          </span>
                        )}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-4 text-slate-600">
                    {contact.title || "—"}
                  </TableCell>
                  <TableCell className="px-4 py-4 text-slate-600">
                    {contact.institution_name || "—"}
                  </TableCell>
                  <TableCell className="px-4 py-4 text-slate-600">
                    {formatPhoneNumber(contact.phone) || "—"}
                  </TableCell>
                  <TableCell className="px-6 py-4 text-slate-600">
                    {formatPhoneNumber(contact.mobile_phone) || "—"}
                  </TableCell>
                  {canManageContacts && (
                    <TableCell className="px-6 py-4">
                      <div className="flex justify-end gap-1">
                      <Button
                        aria-label={`${getFullName(contact)} kaydını düzenle`}
                        onClick={() => openEditForm(contact)}
                        size="icon-sm"
                        type="button"
                        variant="ghost"
                      >
                        <Pencil aria-hidden="true" />
                      </Button>
                      <Button
                        aria-label={`${getFullName(contact)} kaydını sil`}
                        onClick={() => {
                          setContactToDelete(contact);
                          setDeleteError("");
                        }}
                        size="icon-sm"
                        type="button"
                        variant="ghost"
                      >
                        <Trash2 aria-hidden="true" className="text-red-600" />
                      </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {filteredContacts.length === 0 && (
                <TableRow>
                  <TableCell
                    className="px-6 py-14 text-center"
                    colSpan={canManageContacts ? 6 : 5}
                  >
                    <ContactRound
                      aria-hidden="true"
                      className="mx-auto mb-3 size-8 text-slate-300"
                      strokeWidth={1.5}
                    />
                    <p className="font-medium text-slate-700">
                      {contacts.length === 0
                        ? "Henüz kişi kaydı bulunmuyor."
                        : "Aramanızla eşleşen kişi bulunamadı."}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {contacts.length === 0
                        ? "Kişi kayıtları eklendiğinde burada listelenecek."
                        : "Farklı bir arama terimi deneyin."}
                    </p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
            <div className="border-t border-slate-100 px-6 py-3">
              <p className="text-xs text-slate-500">
                {totalCount.toLocaleString("tr-TR")} kayıt
              </p>
            </div>
            <PaginationControls
              page={page}
              pageSize={20}
              totalCount={totalCount}
              onPageChange={setPage}
            />
        </CardContent>
      </Card>

      <ContactFormDialog
        key={formInstance}
        contact={selectedContact}
        errorMessage={formError}
        isOpen={isFormOpen}
        isSaving={isSaving}
        canAssignOwnerInstitution={user?.role === "Sistem Yöneticisi"}
        institutionSuggestions={institutionSuggestions}
        onOpenChange={handleFormOpenChange}
        onSave={handleSaveContact}
        onCreateOption={handleCreateContactOption}
        options={options}
        titleOptions={titleOptions}
      />
      <ContactDeleteDialog
        contactName={contactToDelete ? getFullName(contactToDelete) : null}
        errorMessage={deleteError}
        isDeleting={isDeleting}
        isOpen={contactToDelete !== null}
        onConfirm={handleDeleteContact}
        onOpenChange={handleDeleteOpenChange}
      />
    </div>
  );
}
