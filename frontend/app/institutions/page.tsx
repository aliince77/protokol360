"use client";

import axios from "axios";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Building2, Download, FileSpreadsheet, Mail, Megaphone, Pencil, Plus, Printer, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { InstitutionFormDialog } from "@/components/institutions/institution-form-dialog";
import { InstitutionOutreachDialog } from "@/components/institutions/institution-outreach-dialog";
import { InstitutionRequestsPanel } from "@/components/institutions/institution-requests-panel";
import {
  InstitutionStatsCards,
  PlatformReviewsPanel,
  type InstitutionStatsCardKey,
} from "@/components/institutions/platform-reviews-panel";
import { SystemAnnouncementDialog } from "@/components/institutions/system-announcement-dialog";
import { Input } from "@/components/ui/input";
import { PaginationControls } from "@/components/ui/pagination-controls";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { useStatusBar } from "@/components/layout/status-context";
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import { formatPhoneNumber } from "@/lib/phone";
import { openPrintableReportTab } from "@/lib/print-report";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "@/lib/text";
import { type ExportFormat } from "@/services/auditlogs";
import {
  createInstitution,
  deactivateInstitution,
  downloadInstitutionsReport,
  getInstitutionsPage,
  updateInstitution,
  type ApplicantType,
  type Institution,
  type InstitutionPayload,
  type InstitutionUsageStatus,
} from "@/services/institutions";

type ActiveFilter = "all" | "active" | "inactive";

export default function InstitutionsPage() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const { setStatusMessage } = useStatusBar();
  const isSystemAdmin = user?.role === "Sistem Yöneticisi";

  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | ApplicantType>("all");
  const [usageFilter, setUsageFilter] = useState<"all" | InstitutionUsageStatus>("all");
  const [excludeIndividual, setExcludeIndividual] = useState(false);
  const [outreachInstitution, setOutreachInstitution] = useState<Institution | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);
  const [editingInstitution, setEditingInstitution] =
    useState<Institution | null>(null);
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [institutionType, setInstitutionType] =
    useState<ApplicantType>("institution");
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const [phone, setPhone] = useState("");
  const [landline1, setLandline1] = useState("");
  const [landline2, setLandline2] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [managerFirstName, setManagerFirstName] = useState("");
  const [managerLastName, setManagerLastName] = useState("");
  const [managerTitle, setManagerTitle] = useState("");
  const [managerPhone, setManagerPhone] = useState("");
  const [managerEmail, setManagerEmail] = useState("");
  const [managerPassword, setManagerPassword] = useState("");
  const [sysadminFirstName, setSysadminFirstName] = useState("");
  const [sysadminLastName, setSysadminLastName] = useState("");
  const [sysadminTitle, setSysadminTitle] = useState("");
  const [sysadminPhone, setSysadminPhone] = useState("");
  const [sysadminEmail, setSysadminEmail] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const refreshInstitutions = useCallback(async () => {
    const res = await getInstitutionsPage({
      page,
      search: search.trim() || undefined,
      is_active:
        activeFilter === "all" ? undefined : activeFilter === "active",
      institution_type: typeFilter === "all" ? undefined : typeFilter,
      exclude_individual: excludeIndividual || undefined,
      usage_status: usageFilter === "all" ? undefined : usageFilter,
    });
    setInstitutions(res.results);
    setTotalCount(res.count);
  }, [page, search, activeFilter, typeFilter, excludeIndividual, usageFilter]);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/auth/login");
      return;
    }

    let isMounted = true;
    getInstitutionsPage({
      page,
      search: search.trim() || undefined,
      is_active:
        activeFilter === "all" ? undefined : activeFilter === "active",
      institution_type: typeFilter === "all" ? undefined : typeFilter,
      exclude_individual: excludeIndividual || undefined,
      usage_status: usageFilter === "all" ? undefined : usageFilter,
    })
      .then((res) => {
        if (!isMounted) return;
        setInstitutions(res.results);
        setTotalCount(res.count);
        setErrorMessage("");
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          clearAuthTokens();
          router.replace("/auth/login");
          return;
        }
        setErrorMessage("Kurum listesi yüklenemedi.");
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [page, search, activeFilter, typeFilter, excludeIndividual, usageFilter, router]);

  function openCreate() {
    setEditingInstitution(null);
    setName("");
    setShortName("");
    setInstitutionType("institution");
    setPhone("");
    setLandline1("");
    setLandline2("");
    setEmail("");
    setAddress("");
    setManagerFirstName("");
    setManagerLastName("");
    setManagerTitle("");
    setManagerPhone("");
    setManagerEmail("");
    setManagerPassword("");
    setSysadminFirstName("");
    setSysadminLastName("");
    setSysadminTitle("");
    setSysadminPhone("");
    setSysadminEmail("");
    setFormError("");
    setIsFormOpen(true);
  }

  function openEdit(item: Institution) {
    setEditingInstitution(item);
    setName(item.name);
    setShortName(item.short_name);
    setInstitutionType(item.institution_type ?? "institution");
    setPhone(formatPhoneNumber(item.phone));
    setLandline1(formatPhoneNumber(item.landline_1));
    setLandline2(formatPhoneNumber(item.landline_2));
    setEmail(item.email);
    setAddress(item.address);
    setManagerFirstName(item.manager_first_name ?? "");
    setManagerLastName(item.manager_last_name ?? "");
    setManagerTitle(item.manager_title ?? "");
    setManagerPhone(formatPhoneNumber(item.manager_phone));
    setManagerEmail(item.manager_email ?? "");
    setManagerPassword("");
    setSysadminFirstName(item.sysadmin_first_name ?? "");
    setSysadminLastName(item.sysadmin_last_name ?? "");
    setSysadminTitle(item.sysadmin_title ?? "");
    setSysadminPhone(formatPhoneNumber(item.sysadmin_phone));
    setSysadminEmail(item.sysadmin_email ?? "");
    setFormError("");
    setIsFormOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setFormError("Kurum adı zorunludur.");
      return;
    }
    if (
      !managerFirstName.trim() ||
      !managerLastName.trim() ||
      !managerPhone.trim() ||
      !managerEmail.trim()
    ) {
      setFormError(
        "Kurum Yöneticisi ad, soyad, GSM ve e-posta bilgileri zorunludur."
      );
      return;
    }
    setIsSaving(true);
    setFormError("");

    const payload: InstitutionPayload = {
      name: normalizeTurkishUpper(name),
      short_name: shortName.trim(),
      institution_type: institutionType,
      phone: formatPhoneNumber(phone),
      landline_1: formatPhoneNumber(landline1),
      landline_2: formatPhoneNumber(landline2),
      email: email.trim(),
      address: address.trim(),
      manager_first_name: normalizeTurkishTitle(managerFirstName),
      manager_last_name: normalizeTurkishUpper(managerLastName),
      manager_title: normalizeTurkishTitle(managerTitle),
      manager_phone: formatPhoneNumber(managerPhone),
      manager_email: managerEmail.trim().toLowerCase(),
      ...(!editingInstitution && managerPassword
        ? { manager_password: managerPassword }
        : {}),
      sysadmin_first_name: normalizeTurkishTitle(sysadminFirstName),
      sysadmin_last_name: normalizeTurkishUpper(sysadminLastName),
      sysadmin_title: normalizeTurkishTitle(sysadminTitle),
      sysadmin_phone: formatPhoneNumber(sysadminPhone),
      sysadmin_email: sysadminEmail.trim().toLowerCase(),
    };

    try {
      const saved = editingInstitution
        ? await updateInstitution(editingInstitution.id, payload)
        : await createInstitution(payload);

      if (saved.email_warnings?.length) {
        setStatusMessage(saved.email_warnings.join(" "), "error");
      } else if (editingInstitution) {
        setStatusMessage("Kurum bilgileri güncellendi.", "success");
      } else {
        setStatusMessage(
          sysadminEmail.trim()
            ? "Kurum oluşturuldu; Kurum Yöneticisi ve Kurum Sistem Admini hesapları e-posta ile bildirildi."
            : "Kurum oluşturuldu ve Kurum Yöneticisi hesabı e-posta ile bildirildi.",
          "success"
        );
      }
      setIsFormOpen(false);
      await refreshInstitutions();
    } catch (error: unknown) {
      if (
        axios.isAxiosError(error) &&
        typeof error.response?.data === "object" &&
        error.response.data
      ) {
        const firstMsg = Object.values(error.response.data)
          .flatMap((v) => (Array.isArray(v) ? v : [v]))
          .find((v): v is string => typeof v === "string");
        setFormError(firstMsg ?? "Kurum kaydedilemedi.");
      } else {
        setFormError("Kurum kaydedilemedi. Aynı isimde bir kurum olabilir.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggleActive(item: Institution) {
    setUpdatingId(item.id);
    try {
      if (item.is_active) {
        await deactivateInstitution(item.id);
      } else {
        await updateInstitution(item.id, { is_active: true });
      }
      await refreshInstitutions();
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleExport(format: ExportFormat) {
    setIsExporting(true);
    try {
      await downloadInstitutionsReport(
        {
          search: search.trim() || undefined,
          is_active:
            activeFilter === "all" ? undefined : activeFilter === "active",
        },
        format
      );
      setStatusMessage(
        `Kurum listesi ${format === "xlsx" ? "Excel (.xlsx)" : "CSV"} olarak indirildi.`,
        "success"
      );
    } catch {
      setStatusMessage("Kurum raporu indirilemedi.", "error");
    } finally {
      setIsExporting(false);
    }
  }

  async function handlePrintInstitutions() {
    try {
      const res = await getInstitutionsPage({
        page: 1,
        page_size: 500,
        search: search.trim() || undefined,
        is_active:
          activeFilter === "all" ? undefined : activeFilter === "active",
      });
      const filterLabel =
        activeFilter === "active"
          ? "Yalnızca Aktif Kurumlar"
          : activeFilter === "inactive"
            ? "Yalnızca Pasif Kurumlar"
            : "Tüm Kurumlar";
      const preparedBy =
        [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
        user?.username ||
        "Sistem Yöneticisi";
      const opened = openPrintableReportTab({
        title: `Kurum Listesi Raporu (${filterLabel})`,
        institutionName: "Protokol360 Sistem Yönetimi",
        preparedBy,
        dateRangeLabel: search.trim() ? `Arama: ${search.trim()}` : filterLabel,
        sections: [
          {
            heading: `Kurumlar (${res.count} kayıt)`,
            headers: ["Kurum Adı", "Kısa Ad", "Telefon", "E-posta", "Durum"],
            rows: res.results.map((inst) => [
              inst.name,
              inst.short_name || "—",
              inst.phone || "—",
              inst.email || "—",
              inst.is_active ? "Aktif" : "Pasif",
            ]),
          },
        ],
      });
      if (!opened) {
        setStatusMessage(
          "Açılır pencere engellendi; lütfen tarayıcı izinlerini kontrol edin.",
          "warning"
        );
      }
    } catch {
      setStatusMessage("Yazdırılabilir rapor hazırlanamadı.", "error");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Kurumlar
          </h1>
          <p className="text-sm text-slate-600">
            Sistemdeki kurum kayıtları, iletişim bilgileri ve aktiflik durumu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsAnnouncementOpen(true)}
            className="gap-1.5"
          >
            <Megaphone className="size-4 text-[#16877F]" aria-hidden="true" />
            Sistem Duyurusu
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isExporting}
            onClick={() => void handleExport("xlsx")}
            className="gap-1.5"
          >
            <FileSpreadsheet className="size-4 text-emerald-700" aria-hidden="true" />
            Excel İndir
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isExporting}
            onClick={() => void handleExport("csv")}
            className="gap-1.5"
          >
            <Download className="size-4" aria-hidden="true" />
            CSV İndir
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handlePrintInstitutions()}
            className="gap-1.5"
          >
            <Printer className="size-4" aria-hidden="true" />
            PDF / Yazdır
          </Button>
          {isSystemAdmin && (
            <Button onClick={openCreate}>
              <Plus className="mr-2 size-4" />
              Yeni Kurum
            </Button>
          )}
        </div>
      </div>

      {isSystemAdmin && (
        <InstitutionStatsCards
          refreshKey={statsRefreshKey}
          activeCard={
            activeFilter === "active"
              ? typeFilter === "all"
                ? "all_active"
                : typeFilter
              : null
          }
          onSelectCard={(cardKey: InstitutionStatsCardKey) => {
            const currentKey =
              activeFilter === "active"
                ? typeFilter === "all"
                  ? "all_active"
                  : typeFilter
                : null;
            if (currentKey === cardKey) {
              setActiveFilter("all");
              setTypeFilter("all");
            } else if (cardKey === "all_active") {
              setActiveFilter("active");
              setTypeFilter("all");
            } else {
              setActiveFilter("active");
              setTypeFilter(cardKey);
            }
            setPage(1);
          }}
        />
      )}

      {isSystemAdmin && (
        <InstitutionRequestsPanel
          onApproved={() => {
            setStatsRefreshKey((k) => k + 1);
            void refreshInstitutions();
          }}
        />
      )}

      <Card className="overflow-hidden border-slate-200/80 shadow-sm">
        <CardHeader className="border-b border-teal-100/80 bg-gradient-to-r from-teal-50/80 via-white to-slate-50/70 pb-4">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Building2 className="size-4 text-[#16877F]" />
                  Hızlı Arama ve Kurum Listesi
                </CardTitle>
                <CardDescription>
                  Toplam {totalCount.toLocaleString("tr-TR")} kurum
                </CardDescription>
              </div>
              {(search ||
                activeFilter !== "all" ||
                typeFilter !== "all" ||
                usageFilter !== "all" ||
                excludeIndividual) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setActiveFilter("all");
                    setTypeFilter("all");
                    setUsageFilter("all");
                    setExcludeIndividual(false);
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
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#16877F]" />
                <Input
                  aria-label="Kurumlarda ara"
                  className="h-11 rounded-xl border-2 border-teal-200/90 bg-white pl-10 text-sm shadow-xs placeholder:text-slate-400 focus-visible:border-[#16877F] focus-visible:ring-teal-500/20"
                  placeholder="Kurum ara: Kurum adı, kısa ad, e-posta veya telefon..."
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Kurum türü filtresi"
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value as "all" | ApplicantType);
                    setPage(1);
                  }}
                  className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus-visible:border-[#16877F]"
                >
                  <option value="all">Tüm Türler</option>
                  <option value="institution">Kamu Kurumu</option>
                  <option value="company">Özel Kuruluş</option>
                  <option value="individual">Kişisel / Bireysel</option>
                </select>

                {isSystemAdmin && (
                  <>
                    <select
                      aria-label="Kullanım durumu filtresi"
                      value={usageFilter}
                      onChange={(e) => {
                        setUsageFilter(
                          e.target.value as "all" | InstitutionUsageStatus
                        );
                        setPage(1);
                      }}
                      className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus-visible:border-[#16877F]"
                    >
                      <option value="all">Kullanım: Tümü</option>
                      <option value="active">Aktif Kullananlar</option>
                      <option value="low">Seyrek / Yeni</option>
                      <option value="inactive">Hiç Kullanmayanlar</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        setExcludeIndividual((prev) => !prev);
                        setPage(1);
                      }}
                      aria-pressed={excludeIndividual}
                      className={`h-11 cursor-pointer rounded-xl border px-3 text-xs font-semibold transition-colors ${
                        excludeIndividual
                          ? "border-[#16877F] bg-teal-50 text-[#0F5E58]"
                          : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Bireysel Hariç
                    </button>
                  </>
                )}

                <div className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white p-1 text-xs">
                {(
                  [
                    { id: "all", label: "Tümü" },
                    { id: "active", label: "Aktif" },
                    { id: "inactive", label: "Pasif" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveFilter(tab.id);
                      setPage(1);
                    }}
                    className={`h-8 cursor-pointer rounded-lg px-3 font-medium transition-colors ${
                      activeFilter === tab.id
                        ? "bg-[#16877F] text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {errorMessage && (
            <div
              className="mx-6 mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Kurumlar yükleniyor...
            </p>
          ) : institutions.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Kriterlere uygun kurum bulunamadı.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-6">Kurum Adı</TableHead>
                  <TableHead>Tür</TableHead>
                  <TableHead>Kısa Ad</TableHead>
                  <TableHead>Telefon</TableHead>
                  <TableHead>E-posta</TableHead>
                  <TableHead>Durum</TableHead>
                  {isSystemAdmin && <TableHead>Kullanım Özeti</TableHead>}
                  {isSystemAdmin && (
                    <TableHead className="px-6 text-right">İşlemler</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {institutions.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="px-6 font-medium text-slate-900">
                      {item.name}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {item.institution_type_label || "Kamu Kurumu / Kuruluş"}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {item.short_name || "—"}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {item.phone || "—"}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {item.email || "—"}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {item.is_active ? "Aktif" : "Pasif"}
                      </span>
                    </TableCell>
                    {isSystemAdmin && (
                      <TableCell>
                        {item.usage_summary ? (
                          <div className="space-y-1">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                item.usage_summary.status === "active"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : item.usage_summary.status === "low"
                                    ? "bg-amber-50 text-amber-800"
                                    : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {item.usage_summary.status === "active"
                                ? "Aktif Kullanıyor"
                                : item.usage_summary.status === "low"
                                  ? "Seyrek / Yeni"
                                  : "Hiç Kullanmıyor"}
                            </span>
                            <p className="text-[11px] text-slate-500">
                              {item.usage_summary.active_users} kullanıcı •{" "}
                              {item.usage_summary.records_count} kayıt
                              {item.usage_summary.last_activity_at
                                ? ` • Son: ${new Date(
                                    item.usage_summary.last_activity_at
                                  ).toLocaleDateString("tr-TR")}`
                                : " • Giriş yok"}
                            </p>
                            {item.last_outreach_at && (
                              <p className="text-[11px] font-medium text-teal-700">
                                Destek iletildi:{" "}
                                {new Date(item.last_outreach_at).toLocaleDateString(
                                  "tr-TR"
                                )}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </TableCell>
                    )}
                    {isSystemAdmin && (
                      <TableCell className="px-6 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={updatingId === item.id}
                            onClick={() => setOutreachInstitution(item)}
                            title="Destek İletişimi Gönder"
                            aria-label={`${item.name} için destek iletişimi gönder`}
                            className="text-[#16877F] hover:bg-teal-50 hover:text-[#0F5E58]"
                          >
                            <Mail className="size-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={updatingId === item.id}
                            onClick={() => openEdit(item)}
                            title="Düzenle"
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant={item.is_active ? "ghost" : "outline"}
                            disabled={updatingId === item.id}
                            onClick={() => void handleToggleActive(item)}
                          >
                            {item.is_active ? "Pasifleştir" : "Etkinleştir"}
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <PaginationControls
            page={page}
            pageSize={20}
            totalCount={totalCount}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      {isSystemAdmin && <PlatformReviewsPanel />}

      <InstitutionFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        editingInstitution={editingInstitution}
        isSaving={isSaving}
        formError={formError}
        onSubmit={(e) => void handleSubmit(e)}
        name={name}
        setName={setName}
        shortName={shortName}
        setShortName={setShortName}
        institutionType={institutionType}
        setInstitutionType={setInstitutionType}
        email={email}
        setEmail={setEmail}
        phone={phone}
        setPhone={setPhone}
        landline1={landline1}
        setLandline1={setLandline1}
        landline2={landline2}
        setLandline2={setLandline2}
        address={address}
        setAddress={setAddress}
        managerFirstName={managerFirstName}
        setManagerFirstName={setManagerFirstName}
        managerLastName={managerLastName}
        setManagerLastName={setManagerLastName}
        managerTitle={managerTitle}
        setManagerTitle={setManagerTitle}
        managerPhone={managerPhone}
        setManagerPhone={setManagerPhone}
        managerEmail={managerEmail}
        setManagerEmail={setManagerEmail}
        managerPassword={managerPassword}
        setManagerPassword={setManagerPassword}
        sysadminFirstName={sysadminFirstName}
        setSysadminFirstName={setSysadminFirstName}
        sysadminLastName={sysadminLastName}
        setSysadminLastName={setSysadminLastName}
        sysadminTitle={sysadminTitle}
        setSysadminTitle={setSysadminTitle}
        sysadminPhone={sysadminPhone}
        setSysadminPhone={setSysadminPhone}
        sysadminEmail={sysadminEmail}
        setSysadminEmail={setSysadminEmail}
      />

      <SystemAnnouncementDialog
        open={isAnnouncementOpen}
        onOpenChange={setIsAnnouncementOpen}
        institutions={institutions}
      />

      <InstitutionOutreachDialog
        institution={outreachInstitution}
        onClose={() => setOutreachInstitution(null)}
        onSent={(res) => {
          setStatusMessage(
            `Destek mesajı gönderildi (${res.emailed_count} e-posta, ${res.notified_count} bildirim).`,
            "success"
          );
          void refreshInstitutions();
        }}
      />
    </div>
  );
}
