"use client";

import axios from "axios";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Building2, Download, FileSpreadsheet, Pencil, Plus, Printer, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { formatPhoneInput, formatPhoneNumber } from "@/lib/phone";
import { openPrintableReportTab } from "@/lib/print-report";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "@/lib/text";
import { PasswordInputWithGenerator } from "@/components/users/credentials-checklist";
import { type ExportFormat } from "@/services/auditlogs";
import {
  createInstitution,
  deactivateInstitution,
  downloadInstitutionsReport,
  getInstitutionsPage,
  updateInstitution,
  type Institution,
  type InstitutionPayload,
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
  const [isExporting, setIsExporting] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingInstitution, setEditingInstitution] =
    useState<Institution | null>(null);
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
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
    });
    setInstitutions(res.results);
    setTotalCount(res.count);
  }, [page, search, activeFilter]);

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
  }, [page, search, activeFilter, router]);

  function openCreate() {
    setEditingInstitution(null);
    setName("");
    setShortName("");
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

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="size-4 text-[#16877F]" />
                Kurum Listesi
              </CardTitle>
              <CardDescription>
                Toplam {totalCount.toLocaleString("tr-TR")} kurum
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-slate-400" />
                <Input
                  className="pl-8"
                  placeholder="Kurum ara..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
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
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      activeFilter === tab.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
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
                  <TableHead>Kısa Ad</TableHead>
                  <TableHead>Telefon</TableHead>
                  <TableHead>E-posta</TableHead>
                  <TableHead>Durum</TableHead>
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
                      <TableCell className="px-6 text-right">
                        <div className="inline-flex items-center gap-1">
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

      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => !isSaving && setIsFormOpen(open)}
      >
        <DialogContent
          className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
          showCloseButton={!isSaving}
        >
          <DialogHeader>
            <DialogTitle>
              {editingInstitution ? "Kurumu Düzenle" : "Yeni Kurum Ekle"}
            </DialogTitle>
            <DialogDescription>
              Kurum iletişim bilgilerini, Kurum Yöneticisi ve isteğe bağlı Sistem
              Admini bilgilerini girin.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-5" onSubmit={(e) => void handleSubmit(e)}>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="inst-name"
                  className="text-sm font-medium text-slate-800"
                >
                  Kurum Adı *
                </label>
                <Input
                  id="inst-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={(e) => setName(normalizeTurkishUpper(e.target.value))}
                  placeholder="Örn: MENTEŞE KAYMAKAMLIĞI"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-short"
                    className="text-sm font-medium text-slate-800"
                  >
                    Kısa Ad
                  </label>
                  <Input
                    id="inst-short"
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value)}
                    onBlur={(e) => setShortName(e.target.value.trim())}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-email"
                    className="text-sm font-medium text-slate-800"
                  >
                    Kurum E-posta
                  </label>
                  <Input
                    id="inst-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={(e) => setEmail(e.target.value.trim().toLowerCase())}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-phone"
                    className="text-sm font-medium text-slate-800"
                  >
                    GSM
                  </label>
                  <Input
                    id="inst-phone"
                    placeholder="0 (5XX) XXX XX XX"
                    value={phone}
                    onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
                    onBlur={(e) => setPhone(formatPhoneNumber(e.target.value))}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-landline-1"
                    className="text-sm font-medium text-slate-800"
                  >
                    Sabit Hat 1
                  </label>
                  <Input
                    id="inst-landline-1"
                    placeholder="0 (XXX) XXX XX XX"
                    value={landline1}
                    onChange={(e) =>
                      setLandline1(formatPhoneInput(e.target.value))
                    }
                    onBlur={(e) =>
                      setLandline1(formatPhoneNumber(e.target.value))
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="inst-landline-2"
                    className="text-sm font-medium text-slate-800"
                  >
                    Sabit Hat 2
                  </label>
                  <Input
                    id="inst-landline-2"
                    placeholder="0 (XXX) XXX XX XX"
                    value={landline2}
                    onChange={(e) =>
                      setLandline2(formatPhoneInput(e.target.value))
                    }
                    onBlur={(e) =>
                      setLandline2(formatPhoneNumber(e.target.value))
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="inst-address"
                  className="text-sm font-medium text-slate-800"
                >
                  Adres
                </label>
                <textarea
                  id="inst-address"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  onBlur={(e) => setAddress(e.target.value.trim())}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div>
                <h3 className="text-sm font-semibold text-[#10243A]">
                  Kurum Yöneticisi Bilgileri *
                </h3>
                <p className="text-xs text-slate-500">
                  {editingInstitution
                    ? "Kurum yöneticisi iletişim bilgileri."
                    : "Kurum oluşturulduğunda bu kişi için Kurum Yöneticisi hesabı otomatik açılır ve geçici şifre e-posta ile gönderilir."}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  required
                  placeholder="Ad *"
                  value={managerFirstName}
                  onChange={(e) => setManagerFirstName(e.target.value)}
                  onBlur={(e) =>
                    setManagerFirstName(normalizeTurkishTitle(e.target.value))
                  }
                />
                <Input
                  required
                  placeholder="Soyad *"
                  value={managerLastName}
                  onChange={(e) => setManagerLastName(e.target.value)}
                  onBlur={(e) =>
                    setManagerLastName(normalizeTurkishUpper(e.target.value))
                  }
                />
                <Input
                  placeholder="Ünvan (Örn: Kaymakam, Müdür)"
                  value={managerTitle}
                  onChange={(e) => setManagerTitle(e.target.value)}
                  onBlur={(e) =>
                    setManagerTitle(normalizeTurkishTitle(e.target.value))
                  }
                />
                <Input
                  required
                  placeholder="GSM: 0 (5XX) XXX XX XX *"
                  value={managerPhone}
                  onChange={(e) =>
                    setManagerPhone(formatPhoneInput(e.target.value))
                  }
                  onBlur={(e) =>
                    setManagerPhone(formatPhoneNumber(e.target.value))
                  }
                />
                <Input
                  required
                  type="email"
                  placeholder="E-posta (Kullanıcı Adı) *"
                  value={managerEmail}
                  onChange={(e) => setManagerEmail(e.target.value)}
                  onBlur={(e) =>
                    setManagerEmail(e.target.value.trim().toLowerCase())
                  }
                  className="sm:col-span-2"
                />
                {!editingInstitution && (
                  <div className="space-y-1 sm:col-span-2">
                    <label
                      htmlFor="inst-mgr-pass"
                      className="text-xs font-medium text-slate-700"
                    >
                      Geçici Şifre (boş bırakılırsa otomatik üretilir)
                    </label>
                    <PasswordInputWithGenerator
                      id="inst-mgr-pass"
                      value={managerPassword}
                      onChange={setManagerPassword}
                      placeholder="İsteğe bağlı geçici şifre"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div>
                <h3 className="text-sm font-semibold text-[#10243A]">
                  Kurum Sistem Admini Bilgileri (İsteğe Bağlı)
                </h3>
                <p className="text-xs text-slate-500">
                  {editingInstitution
                    ? "Kurum sistem admini iletişim bilgileri."
                    : "Bilgileri girildiğinde bu kişi için de Kurum Sistem Admini hesabı otomatik açılır ve geçici şifre e-posta ile gönderilir."}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  placeholder="Ad"
                  value={sysadminFirstName}
                  onChange={(e) => setSysadminFirstName(e.target.value)}
                  onBlur={(e) =>
                    setSysadminFirstName(normalizeTurkishTitle(e.target.value))
                  }
                />
                <Input
                  placeholder="Soyad"
                  value={sysadminLastName}
                  onChange={(e) => setSysadminLastName(e.target.value)}
                  onBlur={(e) =>
                    setSysadminLastName(normalizeTurkishUpper(e.target.value))
                  }
                />
                <Input
                  placeholder="Ünvan (Örn: Bilgi İşlem Sorumlusu)"
                  value={sysadminTitle}
                  onChange={(e) => setSysadminTitle(e.target.value)}
                  onBlur={(e) =>
                    setSysadminTitle(normalizeTurkishTitle(e.target.value))
                  }
                />
                <Input
                  placeholder="GSM: 0 (5XX) XXX XX XX"
                  value={sysadminPhone}
                  onChange={(e) =>
                    setSysadminPhone(formatPhoneInput(e.target.value))
                  }
                  onBlur={(e) =>
                    setSysadminPhone(formatPhoneNumber(e.target.value))
                  }
                />
                <Input
                  type="email"
                  placeholder="E-posta"
                  value={sysadminEmail}
                  onChange={(e) => setSysadminEmail(e.target.value)}
                  onBlur={(e) =>
                    setSysadminEmail(e.target.value.trim().toLowerCase())
                  }
                  className="sm:col-span-2"
                />
              </div>
            </div>

            {formError && (
              <p className="text-sm text-red-700" role="alert">
                {formError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => setIsFormOpen(false)}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving
                  ? "Kaydediliyor..."
                  : editingInstitution
                    ? "Güncelle"
                    : "Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
