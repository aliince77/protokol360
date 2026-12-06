"use client";

import axios from "axios";
import { useEffect, useState } from "react";
import {
  Activity,
  Download,
  FileSpreadsheet,
  Printer,
  Search,
  ShieldAlert,
} from "lucide-react";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { useStatusBar } from "@/components/layout/status-context";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  downloadAuditLogsCsv,
  getAuditLogs,
  getUserActivitySummary,
  type AuditAction,
  type AuditLogEntry,
  type UserActivitySummary,
} from "@/services/auditlogs";
import { getContactOptions, type ContactOption } from "@/services/contacts";

type ReportTab = "logs" | "activity";

const ACTION_META: Record<
  AuditAction,
  { label: string; badgeClass: string }
> = {
  create: {
    label: "Oluşturma",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  update: {
    label: "Güncelleme",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  delete: {
    label: "Silme",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  login: {
    label: "Giriş",
    badgeClass: "bg-teal-50 text-[#16877F] border-teal-200",
  },
  logout: {
    label: "Çıkış",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
};

const MODEL_OPTIONS = [
  "Oturum",
  "Kullanıcı",
  "Kurum",
  "Rehber Kişisi",
  "Arama Kaydı",
  "Toplantı / Etkinlik",
  "Ajanda Kaydı",
  "Görev",
  "Makam Notu",
];

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTimeRange(
  firstIso: string | null,
  lastIso: string | null
): string {
  if (!firstIso || !lastIso) return "Kayıt yok";
  const first = new Date(firstIso);
  const last = new Date(lastIso);
  if (Number.isNaN(first.getTime()) || Number.isNaN(last.getTime())) {
    return "Kayıt yok";
  }
  const sameDay =
    first.toLocaleDateString("tr-TR") === last.toLocaleDateString("tr-TR");
  const startLabel = first.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const endLabel = last.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (sameDay) {
    return `${first.toLocaleDateString("tr-TR")} (${startLabel} - ${endLabel})`;
  }
  return `${formatDateTime(firstIso)} → ${formatDateTime(lastIso)}`;
}

export default function ReportsPage() {
  const { user, isLoading: isUserLoading } = useCurrentUser();
  const { setPageSummary, setStatusMessage } = useStatusBar();

  const canViewReports =
    user?.role === "Sistem Yöneticisi" || user?.role === "Kurum Yöneticisi";
  const isSystemAdmin = user?.role === "Sistem Yöneticisi";

  const [activeTab, setActiveTab] = useState<ReportTab>("logs");
  const [institutions, setInstitutions] = useState<ContactOption[]>([]);

  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [institutionFilter, setInstitutionFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [activityRows, setActivityRows] = useState<UserActivitySummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!isSystemAdmin) return;
    getContactOptions()
      .then((res) => setInstitutions(res.institutions ?? []))
      .catch(() => {
        // Ignore institution filter options error
      });
  }, [isSystemAdmin]);

  useEffect(() => {
    if (isUserLoading || !canViewReports) return;
    let cancelled = false;

    async function fetchData() {
      try {
        if (activeTab === "logs") {
          const res = await getAuditLogs({
            page,
            search: search.trim(),
            action: actionFilter,
            model_name: modelFilter,
            institution: isSystemAdmin ? institutionFilter : "",
            date_from: dateFrom,
            date_to: dateTo,
          });
          if (!cancelled) {
            setLogs(res.results);
            setTotalCount(res.count);
            setErrorMessage("");
          }
        } else {
          const rows = await getUserActivitySummary({
            institution: isSystemAdmin ? institutionFilter : "",
            date_from: dateFrom,
            date_to: dateTo,
          });
          if (!cancelled) {
            setActivityRows(rows);
            setErrorMessage("");
          }
        }
      } catch (error: unknown) {
        if (!cancelled) {
          if (axios.isAxiosError(error) && error.response?.status === 403) {
            setErrorMessage("Bu raporu görüntüleme yetkiniz bulunmuyor.");
          } else {
            setErrorMessage("Rapor verileri yüklenemedi.");
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void fetchData();
    return () => {
      cancelled = true;
    };
  }, [
    actionFilter,
    activeTab,
    canViewReports,
    dateFrom,
    dateTo,
    institutionFilter,
    isSystemAdmin,
    isUserLoading,
    modelFilter,
    page,
    search,
  ]);

  useEffect(() => {
    if (!canViewReports || isLoading) return;
    if (activeTab === "logs") {
      setPageSummary(
        `Toplam ${totalCount.toLocaleString("tr-TR")} denetim kaydı`
      );
    } else {
      setPageSummary(
        `Toplam ${activityRows.length.toLocaleString("tr-TR")} kullanıcı izlendi`
      );
    }
    return () => setPageSummary(null);
  }, [
    activeTab,
    activityRows.length,
    canViewReports,
    isLoading,
    setPageSummary,
    totalCount,
  ]);

  async function handleExportCsv() {
    setIsExporting(true);
    try {
      await downloadAuditLogsCsv({
        search: search.trim(),
        action: actionFilter,
        model_name: modelFilter,
        institution: isSystemAdmin ? institutionFilter : "",
        date_from: dateFrom,
        date_to: dateTo,
      });
      setStatusMessage("Denetim raporu CSV olarak indirildi.", "success");
    } catch {
      setStatusMessage("Rapor indirilemedi.", "error");
    } finally {
      setIsExporting(false);
    }
  }

  if (isUserLoading) {
    return <p className="text-sm text-slate-500">Raporlar yükleniyor...</p>;
  }

  if (!canViewReports) {
    return (
      <Card className="border-amber-200">
        <CardHeader>
          <div className="flex items-center gap-2 text-amber-900">
            <ShieldAlert className="size-5" aria-hidden="true" />
            <CardTitle>Erişim yetkisi gerekli</CardTitle>
          </div>
          <CardDescription>
            Denetim ve aktivite raporlarını yalnızca Sistem Yöneticisi ve Kurum
            Yöneticisi görüntüleyebilir.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[#16877F]">Analiz</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#10243A]">
            Raporlar
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {isSystemAdmin
              ? "Tüm kurumların kullanıcı işlem geçmişini, IP adreslerini ve aktiflik saatlerini takip edin."
              : `${user?.institution_name ?? "Kurumunuz"} kullanıcılarının işlem geçmişini, IP adreslerini ve aktiflik saatlerini takip edin.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {activeTab === "logs" && (
            <Button
              type="button"
              variant="outline"
              disabled={isExporting}
              onClick={() => void handleExportCsv()}
              className="gap-2"
            >
              <Download className="size-4" aria-hidden="true" />
              {isExporting ? "İndiriliyor..." : "CSV / Excel İndir"}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => window.print()}
            className="gap-2"
          >
            <Printer className="size-4" aria-hidden="true" />
            Yazdır
          </Button>
        </div>
      </header>

      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs print:hidden">
        <button
          type="button"
          onClick={() => {
            setActiveTab("logs");
            setPage(1);
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "logs"
              ? "bg-[#18243A] text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <FileSpreadsheet className="size-4" aria-hidden="true" />
          İşlem ve Denetim Kayıtları
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("activity")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "activity"
              ? "bg-[#18243A] text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Activity className="size-4" aria-hidden="true" />
          Kullanıcı Aktiflik Saatleri
        </button>
      </div>

      <Card className="border-slate-200/80 shadow-sm print:hidden">
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-6">
          {activeTab === "logs" && (
            <div className="relative lg:col-span-2">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Kullanıcı, kayıt, açıklama veya IP ara..."
                className="pl-9"
              />
            </div>
          )}

          {activeTab === "logs" && (
            <select
              aria-label="İşlem Türü"
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
            >
              <option value="">Tüm İşlemler</option>
              <option value="login">Giriş</option>
              <option value="create">Oluşturma</option>
              <option value="update">Güncelleme</option>
              <option value="delete">Silme</option>
            </select>
          )}

          {activeTab === "logs" && (
            <select
              aria-label="Modül"
              value={modelFilter}
              onChange={(e) => {
                setModelFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
            >
              <option value="">Tüm Modüller</option>
              {MODEL_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          )}

          {isSystemAdmin && (
            <select
              aria-label="Kurum"
              value={institutionFilter}
              onChange={(e) => {
                setInstitutionFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
            >
              <option value="">Tüm Kurumlar</option>
              {institutions.map((inst) => (
                <option key={inst.id} value={String(inst.id)}>
                  {inst.name}
                </option>
              ))}
            </select>
          )}

          <Input
            type="date"
            aria-label="Başlangıç tarihi"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />
          <Input
            type="date"
            aria-label="Bitiş tarihi"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
          />
        </CardContent>
      </Card>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {activeTab === "logs" ? (
        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">İşlem Geçmişi</CardTitle>
            <CardDescription>
              Her kaydın kim tarafından, ne zaman ve hangi IP adresinden
              yapıldığını gösterir.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tarih / Saat</TableHead>
                  <TableHead>Kullanıcı</TableHead>
                  {isSystemAdmin && <TableHead>Kurum</TableHead>}
                  <TableHead>İşlem</TableHead>
                  <TableHead>Modül</TableHead>
                  <TableHead>Açıklama / Kayıt</TableHead>
                  <TableHead>IP Adresi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell
                      colSpan={isSystemAdmin ? 7 : 6}
                      className="py-8 text-center text-slate-500"
                    >
                      Kayıtlar yükleniyor...
                    </TableCell>
                  </TableRow>
                ) : logs.length > 0 ? (
                  logs.map((item) => {
                    const meta = ACTION_META[item.action] ?? {
                      label: item.action,
                      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
                    };
                    return (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-nowrap text-xs text-slate-600">
                          {formatDateTime(item.created_at)}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-900">
                            {item.user_name}
                          </div>
                          {item.user_email && (
                            <div className="text-xs text-slate-500">
                              {item.user_email}
                            </div>
                          )}
                        </TableCell>
                        {isSystemAdmin && (
                          <TableCell className="text-sm text-slate-600">
                            {item.institution_name || "—"}
                          </TableCell>
                        )}
                        <TableCell>
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm text-slate-700">
                          {item.model_name}
                        </TableCell>
                        <TableCell className="max-w-md text-sm text-slate-700">
                          <div className="truncate font-medium">
                            {item.description || item.object_repr || "—"}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-xs text-slate-600">
                          {item.ip_address || "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={isSystemAdmin ? 7 : 6}
                      className="py-8 text-center text-slate-500"
                    >
                      Filtrelere uygun denetim kaydı bulunamadı.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <PaginationControls
              page={page}
              pageSize={20}
              totalCount={totalCount}
              onPageChange={setPage}
            />
          </CardContent>
        </Card>
      ) : (
        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">
              Kullanıcı Aktiflik Saatleri ve IP Özeti
            </CardTitle>
            <CardDescription>
              Kullanıcıların ilk ve son işlem saatlerini, toplam işlem sayısını
              ve kullandıkları IP adreslerini görüntüler.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kullanıcı</TableHead>
                  <TableHead>Rol</TableHead>
                  {isSystemAdmin && <TableHead>Kurum</TableHead>}
                  <TableHead>Aktif Saat Aralığı</TableHead>
                  <TableHead>Son Görülme</TableHead>
                  <TableHead>İşlem / Giriş</TableHead>
                  <TableHead>IP Adresleri</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell
                      colSpan={isSystemAdmin ? 7 : 6}
                      className="py-8 text-center text-slate-500"
                    >
                      Aktiflik özeti yükleniyor...
                    </TableCell>
                  </TableRow>
                ) : activityRows.length > 0 ? (
                  activityRows.map((row) => (
                    <TableRow key={row.user_id}>
                      <TableCell>
                        <div className="font-medium text-slate-900">
                          {row.user_name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {row.username}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-slate-700">
                        {row.role || "—"}
                      </TableCell>
                      {isSystemAdmin && (
                        <TableCell className="text-sm text-slate-600">
                          {row.institution_name || "—"}
                        </TableCell>
                      )}
                      <TableCell className="whitespace-nowrap text-xs text-slate-700">
                        {formatTimeRange(row.first_activity, row.last_activity)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-slate-600">
                        {formatDateTime(row.last_seen_at)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-slate-700">
                        <span className="font-semibold">{row.total_actions}</span>{" "}
                        işlem •{" "}
                        <span className="text-slate-500">
                          {row.login_count} giriş
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-600">
                        {row.ip_addresses.length > 0
                          ? row.ip_addresses.join(", ")
                          : "—"}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={isSystemAdmin ? 7 : 6}
                      className="py-8 text-center text-slate-500"
                    >
                      Kullanıcı aktivite kaydı bulunamadı.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
