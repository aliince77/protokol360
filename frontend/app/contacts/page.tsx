"use client";

import axios from "axios";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ContactRound,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Search,
  Star,
  Tag,
  Trash2,
  Upload,
} from "lucide-react";
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import { formatPhoneNumber } from "@/lib/phone";
import { openPrintableReportTab } from "@/lib/print-report";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ContactCategoriesDialog } from "@/components/contacts/contact-categories-dialog";
import { ContactDeleteDialog } from "@/components/contacts/contact-delete-dialog";
import { ContactFormDialog } from "@/components/contacts/contact-form-dialog";
import { ContactImportDialog } from "@/components/contacts/contact-import-dialog";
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
  downloadContactsReport,
  getContactOptions,
  getContactsPage,
  toggleContactFavorite,
  updateContact,
  type Contact,
  type ContactOption,
  type ContactOptionType,
  type ContactOptions,
  type ContactPayload,
} from "@/services/contacts";
import { type ExportFormat } from "@/services/auditlogs";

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

type ContactSortField =
  | "first_name"
  | "title"
  | "institution_name"
  | "category__name"
  | "phone"
  | "mobile_phone";
type SortDirection = "asc" | "desc";

function getOrderingParam(
  field: ContactSortField,
  direction: SortDirection
): string {
  const prefix = direction === "desc" ? "-" : "";
  if (field === "first_name") {
    return `${prefix}first_name,${prefix}last_name`;
  }
  return `${prefix}${field}`;
}

export default function ContactsPage() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const canManageContacts = canManageOperationsRole(user?.role);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [options, setOptions] = useState<ContactOptions>({
    institutions: [],
    categories: [],
  });
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortField, setSortField] = useState<ContactSortField>("first_name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formInstance, setFormInstance] = useState(0);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [contactToDelete, setContactToDelete] = useState<Contact | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<{
    text: string;
    tone: "success" | "error";
  } | null>(null);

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
            page_size: pageSize,
            search: search.trim() || undefined,
            category: categoryFilter ? Number(categoryFilter) : undefined,
            is_favorite: favoritesOnly ? true : undefined,
            ordering: getOrderingParam(sortField, sortDirection),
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
  }, [router, page, pageSize, search, categoryFilter, favoritesOnly, sortField, sortDirection]);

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

  const categoryNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const cat of options.categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [options.categories]);

  const sortedCategories = useMemo(
    () =>
      [...options.categories].sort((a, b) =>
        a.name.localeCompare(b.name, "tr-TR")
      ),
    [options.categories]
  );

  const getCategoryName = useCallback(
    (contact: Contact): string => {
      if (contact.category_name) {
        return contact.category_name;
      }
      if (contact.category) {
        return categoryNameById.get(contact.category) ?? "";
      }
      return "";
    },
    [categoryNameById]
  );

  function handleSort(field: ContactSortField) {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
    setPage(1);
  }

  function renderSortIcon(field: ContactSortField) {
    if (sortField !== field) {
      return <ArrowUpDown aria-hidden="true" className="size-3.5 text-slate-400" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp aria-hidden="true" className="size-3.5 text-[#16877F]" />
    ) : (
      <ArrowDown aria-hidden="true" className="size-3.5 text-[#16877F]" />
    );
  }

  async function handleToggleFavorite(contact: Contact) {
    const nextValue = !contact.is_favorite;
    try {
      const updated = await toggleContactFavorite(contact.id, nextValue);
      setContacts((current) => {
        if (favoritesOnly && !updated.is_favorite) {
          return current.filter((item) => item.id !== updated.id);
        }
        return current.map((item) => (item.id === updated.id ? updated : item));
      });
      if (favoritesOnly && !updated.is_favorite) {
        setTotalCount((count) => Math.max(0, count - 1));
      }
    } catch {
      setExportFeedback({
        text: "Favori durumu güncellenemedi.",
        tone: "error",
      });
    }
  }

  const filteredContacts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("tr-TR");
    const filtered = contacts.filter((contact) => {
      if (favoritesOnly && !contact.is_favorite) {
        return false;
      }
      if (categoryFilter && contact.category !== Number(categoryFilter)) {
        return false;
      }
      if (!query) {
        return true;
      }
      return [
        getFullName(contact),
        contact.title ?? "",
        contact.institution_name ?? "",
        contact.email ?? "",
        contact.phone ?? "",
        formatPhoneNumber(contact.phone),
        contact.mobile_phone ?? "",
        formatPhoneNumber(contact.mobile_phone),
        getCategoryName(contact),
      ].some((value) => value.toLocaleLowerCase("tr-TR").includes(query));
    });

    const dir = sortDirection === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let valA = "";
      let valB = "";
      switch (sortField) {
        case "first_name":
          valA = getFullName(a);
          valB = getFullName(b);
          break;
        case "title":
          valA = a.title ?? "";
          valB = b.title ?? "";
          break;
        case "institution_name":
          valA = a.institution_name ?? "";
          valB = b.institution_name ?? "";
          break;
        case "category__name":
          valA = getCategoryName(a);
          valB = getCategoryName(b);
          break;
        case "phone":
          valA = a.phone ?? "";
          valB = b.phone ?? "";
          break;
        case "mobile_phone":
          valA = a.mobile_phone ?? "";
          valB = b.mobile_phone ?? "";
          break;
      }
      return valA.localeCompare(valB, "tr-TR") * dir;
    });
  }, [contacts, getCategoryName, search, categoryFilter, favoritesOnly, sortField, sortDirection]);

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

  const contactFilterParams = {
    search: search.trim() || undefined,
    category: categoryFilter ? Number(categoryFilter) : undefined,
    is_favorite: favoritesOnly ? true : undefined,
    ordering: getOrderingParam(sortField, sortDirection),
  };

  async function handleCategoriesChanged() {
    try {
      const [contactOptions, contactPage] = await Promise.all([
        getContactOptions(),
        getContactsPage({
          page,
          page_size: pageSize,
          search: search.trim() || undefined,
          category: categoryFilter ? Number(categoryFilter) : undefined,
          is_favorite: favoritesOnly ? true : undefined,
          ordering: getOrderingParam(sortField, sortDirection),
        }),
      ]);
      setOptions(contactOptions);
      setContacts(contactPage.results);
      setTotalCount(contactPage.count);
      if (
        categoryFilter &&
        !contactOptions.categories.some(
          (cat) => cat.id === Number(categoryFilter)
        )
      ) {
        setCategoryFilter("");
        setPage(1);
      }
    } catch {
      // ignore background refresh error
    }
  }

  async function handleExport(format: ExportFormat) {
    setIsExporting(true);
    setExportFeedback(null);
    try {
      await downloadContactsReport(contactFilterParams, format);
      setExportFeedback({
        text: `Rehber listesi ${format === "xlsx" ? "Excel (.xlsx)" : "CSV"} olarak indirildi.`,
        tone: "success",
      });
    } catch {
      setExportFeedback({
        text: "Rehber raporu indirilemedi.",
        tone: "error",
      });
    } finally {
      setIsExporting(false);
    }
  }

  async function handlePrintContacts() {
    setExportFeedback(null);
    try {
      const records = await getContactsPage({
        page: 1,
        page_size: 500,
        ...contactFilterParams,
      });
      const selectedCategoryName = categoryFilter
        ? categoryNameById.get(Number(categoryFilter))
        : undefined;
      const preparedBy =
        [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
        user?.username ||
        "Kullanıcı";
      const opened = openPrintableReportTab({
        title: selectedCategoryName
          ? `Rehber Listesi (${selectedCategoryName})`
          : "Rehber Listesi Raporu",
        institutionName: user?.institution_name ?? "Protokol360",
        institutionLogoUrl: user?.institution_logo ?? null,
        preparedBy,
        dateRangeLabel: [
          favoritesOnly ? "Sadece Favoriler" : "Tüm Kişiler",
          selectedCategoryName ? `Kategori: ${selectedCategoryName}` : "Tüm Kategoriler",
          search.trim() ? `Arama: ${search.trim()}` : "",
        ]
          .filter(Boolean)
          .join(" • "),
        sections: [
          {
            heading: `Rehber Kişileri (${records.count} kayıt)`,
            headers: [
              "Ad Soyad",
              "Ünvan",
              "Kurum",
              "Kategori",
              "Telefon",
              "Cep Telefonu",
              "Durum",
            ],
            rows: records.results.map((c) => [
              getFullName(c),
              c.title || "—",
              c.institution_name || "—",
              getCategoryName(c) || "—",
              formatPhoneNumber(c.phone) || "—",
              formatPhoneNumber(c.mobile_phone) || "—",
              c.is_active ? "Aktif" : "Pasif",
            ]),
          },
        ],
      });
      if (!opened) {
        setExportFeedback({
          text: "Açılır pencere engellendi; lütfen tarayıcı izinlerini kontrol edin.",
          tone: "error",
        });
      }
    } catch {
      setExportFeedback({
        text: "Yazdırılabilir rehber raporu hazırlanamadı.",
        tone: "error",
      });
    }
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
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-sm font-semibold text-teal-800 shadow-xs">
            <ContactRound aria-hidden="true" className="size-4 text-[#16877F]" />
            {totalCount.toLocaleString("tr-TR")} kişi
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50/80 p-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isExporting}
              onClick={() => void handleExport("xlsx")}
              className="h-8 gap-1.5 text-xs text-slate-700 hover:bg-white"
            >
              <FileSpreadsheet className="size-3.5 text-emerald-700" aria-hidden="true" />
              Excel
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isExporting}
              onClick={() => void handleExport("csv")}
              className="h-8 gap-1.5 text-xs text-slate-700 hover:bg-white"
            >
              <Download className="size-3.5" aria-hidden="true" />
              CSV
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void handlePrintContacts()}
              className="h-8 gap-1.5 text-xs text-slate-700 hover:bg-white"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              PDF / Yazdır
            </Button>
            {canManageContacts && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsImportOpen(true)}
                  className="h-8 gap-1.5 text-xs text-slate-700 hover:bg-white"
                >
                  <Upload className="size-3.5 text-[#16877F]" aria-hidden="true" />
                  Yükle
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsCategoriesOpen(true)}
                  className="h-8 gap-1.5 text-xs text-slate-700 hover:bg-white"
                >
                  <Tag className="size-3.5 text-[#16877F]" aria-hidden="true" />
                  Kategoriler
                </Button>
              </>
            )}
          </div>
          {canManageContacts && (
            <Button
              className="gap-2 shadow-sm"
              onClick={openCreateForm}
              type="button"
            >
              <Plus aria-hidden="true" />
              Yeni kişi
            </Button>
          )}
        </div>
      </header>

      {exportFeedback && (
        <p
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-sm ${
            exportFeedback.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {exportFeedback.text}
        </p>
      )}

      <Card className="overflow-hidden border-slate-200/80 shadow-sm">
        <CardHeader className="border-b border-teal-100/80 bg-gradient-to-r from-teal-50/80 via-white to-slate-50/70 pb-4">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <CardTitle className="text-base font-semibold text-slate-900">
                  Hızlı Arama ve Kişi Listesi
                </CardTitle>
                <CardDescription>
                  Ad, ünvan, kurum, kategori veya telefon numarasına göre anında arayın; sütun başlıklarına tıklayarak sıralayın.
                </CardDescription>
              </div>
              {(search || categoryFilter || favoritesOnly) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setCategoryFilter("");
                    setFavoritesOnly(false);
                    setPage(1);
                  }}
                  className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-teal-300 hover:text-teal-700"
                >
                  Filtreleri Temizle
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#16877F]"
                />
                <Input
                  aria-label="Rehberde ara"
                  className="h-11 rounded-xl border-2 border-teal-200/90 bg-white pl-10 text-sm shadow-xs placeholder:text-slate-400 focus-visible:border-[#16877F] focus-visible:ring-teal-500/20"
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Rehberde ara: Ad, soyad, ünvan, kurum, kategori veya telefon..."
                  type="search"
                  value={search}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={favoritesOnly ? "default" : "outline"}
                  aria-pressed={favoritesOnly}
                  onClick={() => {
                    setFavoritesOnly((prev) => !prev);
                    setPage(1);
                  }}
                  className={`h-11 gap-1.5 rounded-xl px-3.5 ${
                    favoritesOnly
                      ? "bg-amber-500 text-white shadow-xs hover:bg-amber-600"
                      : "border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50/50"
                  }`}
                >
                  <Star
                    aria-hidden="true"
                    className={`size-4 ${
                      favoritesOnly
                        ? "fill-white text-white"
                        : "fill-amber-400 text-amber-500"
                    }`}
                  />
                  Favoriler
                </Button>
                <select
                  aria-label="Kategoriye göre filtrele"
                  className="h-11 min-w-[200px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus-visible:border-[#16877F] focus-visible:ring-3 focus-visible:ring-teal-500/20"
                  onChange={(event) => {
                    setCategoryFilter(event.target.value);
                    setPage(1);
                  }}
                  value={categoryFilter}
                >
                  <option value="">Tüm Kategoriler</option>
                  {sortedCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          <Table className="min-w-[920px] text-left">
            <TableHeader className="border-y border-slate-200 bg-slate-100/90">
              <TableRow className="divide-x divide-slate-200/70 hover:bg-transparent">
                <TableHead className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                  <button
                    type="button"
                    onClick={() => handleSort("first_name")}
                    className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-900"
                  >
                    Ad Soyad
                    {renderSortIcon("first_name")}
                  </button>
                </TableHead>
                <TableHead className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                  <button
                    type="button"
                    onClick={() => handleSort("title")}
                    className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-900"
                  >
                    Ünvan
                    {renderSortIcon("title")}
                  </button>
                </TableHead>
                <TableHead className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                  <button
                    type="button"
                    onClick={() => handleSort("institution_name")}
                    className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-900"
                  >
                    Kurum
                    {renderSortIcon("institution_name")}
                  </button>
                </TableHead>
                <TableHead className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                  <button
                    type="button"
                    onClick={() => handleSort("category__name")}
                    className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-900"
                  >
                    Kategori
                    {renderSortIcon("category__name")}
                  </button>
                </TableHead>
                <TableHead className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                  <button
                    type="button"
                    onClick={() => handleSort("phone")}
                    className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-900"
                  >
                    Telefon
                    {renderSortIcon("phone")}
                  </button>
                </TableHead>
                <TableHead className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                  <button
                    type="button"
                    onClick={() => handleSort("mobile_phone")}
                    className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-900"
                  >
                    Cep Telefonu
                    {renderSortIcon("mobile_phone")}
                  </button>
                </TableHead>
                {canManageContacts && (
                  <TableHead className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-600" scope="col">
                    İşlemler
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredContacts.map((contact) => (
                <TableRow
                  key={contact.id}
                  className="divide-x divide-slate-100 border-b border-slate-100 transition-colors even:bg-slate-50/60 hover:bg-teal-50/40"
                >
                  <TableCell className="px-4 py-1.5">
                    <div className="flex items-center gap-2">
                      {canManageContacts ? (
                        <button
                          type="button"
                          aria-label={
                            contact.is_favorite
                              ? `${getFullName(contact)} favorilerden çıkar`
                              : `${getFullName(contact)} favorilere ekle`
                          }
                          title={
                            contact.is_favorite
                              ? "Favorilerden çıkar"
                              : "Favorilere ekle"
                          }
                          onClick={() => void handleToggleFavorite(contact)}
                          className="shrink-0 cursor-pointer rounded p-0.5 transition-colors hover:bg-amber-50"
                        >
                          <Star
                            aria-hidden="true"
                            className={`size-3.5 ${
                              contact.is_favorite
                                ? "fill-amber-400 text-amber-500"
                                : "text-slate-300 hover:text-amber-400"
                            }`}
                          />
                        </button>
                      ) : (
                        contact.is_favorite && (
                          <Star
                            aria-hidden="true"
                            className="size-3.5 shrink-0 fill-amber-400 text-amber-500"
                          />
                        )
                      )}
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-teal-50 text-[11px] font-semibold text-teal-800">
                        {getInitials(contact)}
                      </span>
                      <span className="min-w-0 leading-tight">
                        <span className="flex items-center gap-1.5">
                          {canManageContacts ? (
                            <button
                              type="button"
                              onClick={() => openEditForm(contact)}
                              className="cursor-pointer truncate text-left text-[13px] font-semibold text-slate-800 transition-colors hover:text-[#16877F] hover:underline focus-visible:outline-none focus-visible:underline"
                            >
                              {getFullName(contact)}
                            </button>
                          ) : (
                            <span className="truncate text-[13px] font-semibold text-slate-800">
                              {getFullName(contact)}
                            </span>
                          )}
                          {!contact.is_active && (
                            <span className="inline-flex shrink-0 rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                              Pasif
                            </span>
                          )}
                        </span>
                        {contact.email && (
                          <a
                            href={`mailto:${contact.email}`}
                            className="block truncate text-[11px] text-slate-400 hover:text-[#16877F] hover:underline"
                          >
                            {contact.email}
                          </a>
                        )}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell
                    className="max-w-[180px] truncate px-3 py-1.5 text-xs text-slate-700"
                    title={contact.title || undefined}
                  >
                    {contact.title || "—"}
                  </TableCell>
                  <TableCell
                    className="max-w-[190px] truncate px-3 py-1.5 text-xs text-slate-700"
                    title={contact.institution_name || undefined}
                  >
                    {contact.institution_name || "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap px-3 py-1.5">
                    {getCategoryName(contact) ? (
                      <span className="inline-flex rounded-md border border-teal-200/70 bg-teal-50/80 px-2 py-0.5 text-[11px] font-medium text-teal-800">
                        {getCategoryName(contact)}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap px-3 py-1.5 text-xs tabular-nums text-slate-700">
                    {contact.phone ? (
                      <a
                        href={`tel:${contact.phone.replace(/\s+/g, "")}`}
                        className="hover:text-[#16877F] hover:underline"
                      >
                        {formatPhoneNumber(contact.phone)}
                      </a>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap px-3 py-1.5 text-xs tabular-nums text-slate-700">
                    {contact.mobile_phone ? (
                      <a
                        href={`tel:${contact.mobile_phone.replace(/\s+/g, "")}`}
                        className="hover:text-[#16877F] hover:underline"
                      >
                        {formatPhoneNumber(contact.mobile_phone)}
                      </a>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </TableCell>
                  {canManageContacts && (
                    <TableCell className="px-4 py-1.5">
                      <div className="flex justify-end gap-0.5">
                        <Button
                          aria-label={`${getFullName(contact)} kaydını düzenle`}
                          className="size-7"
                          onClick={() => openEditForm(contact)}
                          size="icon-sm"
                          type="button"
                          variant="ghost"
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          aria-label={`${getFullName(contact)} kaydını sil`}
                          className="size-7"
                          onClick={() => {
                            setContactToDelete(contact);
                            setDeleteError("");
                          }}
                          size="icon-sm"
                          type="button"
                          variant="ghost"
                        >
                          <Trash2 aria-hidden="true" className="size-3.5 text-red-600" />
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
                    colSpan={canManageContacts ? 7 : 6}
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
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-3">
              <p className="text-xs text-slate-500">
                {totalCount.toLocaleString("tr-TR")} kayıt
              </p>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <span>Sayfa başına:</span>
                <select
                  aria-label="Sayfa başına gösterilecek kayıt sayısı"
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setPage(1);
                  }}
                >
                  <option value={10}>10 kişi</option>
                  <option value={20}>20 kişi</option>
                  <option value={50}>50 kişi</option>
                  <option value={100}>100 kişi</option>
                </select>
              </label>
            </div>
            <PaginationControls
              page={page}
              pageSize={pageSize}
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
      <ContactCategoriesDialog
        isOpen={isCategoriesOpen}
        onOpenChange={setIsCategoriesOpen}
        onChanged={handleCategoriesChanged}
      />
      <ContactImportDialog
        isOpen={isImportOpen}
        onOpenChange={setIsImportOpen}
        categories={sortedCategories}
        institutions={options.institutions}
        canAssignOwnerInstitution={user?.role === "Sistem Yöneticisi"}
        onImported={handleCategoriesChanged}
      />
    </div>
  );
}
